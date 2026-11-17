# frozen_string_literal: true

require "rails_helper"
require "ruby_llm"

RSpec.describe WulinAgent::Runner do
  include ActiveSupport::Testing::TimeHelpers

  let(:admin) { User.create!(email: "admin-#{SecureRandom.hex(4)}@example.com", admin: true) }

  before do
    WulinAgent::Catalog.reset!
    WulinAgent::ToolRegistry.reset!
    load_dummy_grids
  end

  # ruby_llm builds a chat only for a configured provider; no request is sent.
  around do |example|
    keys = %i[openai_api_key anthropic_api_key].to_h { |key| [key, RubyLLM.config.public_send(key)] }
    keys.each_key { |key| RubyLLM.config.public_send(:"#{key}=", "test-key") }
    example.run
  ensure
    keys.each { |key, value| RubyLLM.config.public_send(:"#{key}=", value) }
  end

  # A real RubyLLM::Chat whose model replies are scripted, so the conversation
  # loop, tool execution and approval pauses are ruby_llm's own. Each reply is
  # {content:, chunks:, tool_calls: [{id:, name:, arguments:}]} or {raise:};
  # model, thinking, thinking_signature and raw_reasoning go on the message,
  # with a usage entry naming the model as a provider's response would.
  # Returns the messages the model was asked with, one array per request;
  # the chats it built are in @chats.
  def script_model(*replies)
    requests = []
    @chats = []
    allow(RubyLLM).to receive(:chat).and_wrap_original do |original, **options|
      original.call(**options).tap do |chat|
        @chats << chat
        allow(chat).to receive(:with_tool_options).and_call_original
        allow(chat).to receive(:with_temperature).and_call_original
        allow(chat).to receive(:with_thinking).and_return(chat)
        allow(chat).to receive(:generate) do |&block|
          requests << chat.messages.dup
          reply = replies.shift or raise "the model was asked more often than scripted"
          raise reply[:raise] if reply[:raise]

          Array(reply[:chunks]).each { |text| block&.call(RubyLLM::Chunk.new(role: :assistant, content: text)) }
          calls = Array(reply[:tool_calls]).to_h { |call| [call[:id], RubyLLM::ToolCall.new(**call)] }
          produced = reply[:model] && [RubyLLM::Accounting::Usage::Entry.new(operation: :chat, provider: "anthropic",
            model: reply[:model], status: :succeeded)]
          chat.add_message(role: :assistant, content: reply[:content].to_s, tool_calls: calls.presence,
            usage_entries: produced, **reply.slice(:model, :thinking, :thinking_signature, :raw_reasoning))
        end
      end
    end
    requests
  end

  # What ConversationsController replays after a turn paused for approval.
  def paused_turn(call_id, tool, arguments, token)
    [
      {role: :user, content: "Please #{tool}"},
      {
        role: :assistant,
        content: "",
        metadata: {
          "tool_calls" => [{"id" => call_id, "name" => tool, "arguments" => arguments}],
          "tool_results" => [{"id" => call_id, "name" => tool,
                              "result" => {"status" => "approval_required", "approval_token" => token}}]
        }
      }
    ]
  end

  def tool_message(messages, call_id)
    message = messages.find { |msg| msg.tool_result? && msg.tool_call_id == call_id }
    JSON.parse(message.content.to_s)
  end

  describe "#tools" do
    it "returns RubyLLM tools scoped to the user" do
      runner = described_class.new(user: admin)
      names = runner.tools.map(&:name)

      expect(names).to include("list_records", "people__greet", "knowledge_search")
    end

    it "mentions knowledge_search in the system prompt" do
      runner = described_class.new(user: admin)

      expect(runner.send(:system_prompt)).to include("knowledge_search")
    end

    it "injects global acronyms into the system prompt" do
      WulinAgent::Knowledge.create!(key: "NHK", value: "Customer NHK", category: "acronym")
      WulinAgent::Knowledge.create!(key: "X", value: "scoped", category: "acronym", scope: "orders")

      prompt = described_class.new(user: admin).send(:system_prompt)

      expect(prompt).to include("Domain acronyms:")
      expect(prompt).to include("NHK: Customer NHK")
      expect(prompt).not_to include("X: scoped")
    end

    it "omits the acronyms section when none are configured" do
      prompt = described_class.new(user: admin).send(:system_prompt)

      expect(prompt).not_to include("Domain acronyms:")
    end

    it "respects approval_mode when building tools" do
      runner = described_class.new(user: admin, approval_mode: :confirm_writes)
      destroy = runner.tools.find { |t| t.name == "destroy_record" }
      list = runner.tools.find { |t| t.name == "list_records" }

      expect(destroy.requires_approval?).to be(true)
      expect(list.requires_approval?).to be(false)
    end
  end

  describe "#run" do
    it "asks the model with the user's tools, one tool call per response" do
      requests = script_model({content: "There are 0 people."})

      runner = described_class.new(user: admin)
      response = runner.run("How many people?")

      expect(RubyLLM).to have_received(:chat).with(model: RubyLLM.config.default_model)
      expect(response).to eq("There are 0 people.")
      expect(requests.first.last.content).to eq("How many people?")
      expect(requests.first.first.role).to eq(:system)
    end

    it "uses an explicit model when passed" do
      script_model({content: "ok"})

      described_class.new(user: admin, model: "claude-sonnet-5-5").run("hi")

      expect(RubyLLM).to have_received(:chat).with(model: "claude-sonnet-5-5")
    end

    describe "temperature and thinking from WulinAgent config" do
      after do
        WulinAgent.config.temperature = nil
        WulinAgent.config.thinking_effort = nil
      end

      it "sends temperature to a model that takes it" do
        script_model({content: "ok"})
        WulinAgent.config.temperature = 0.7

        described_class.new(user: admin, model: "gpt-4.1").run("hi")

        expect(@chats.first).to have_received(:with_temperature).with(0.7)
        expect(@chats.first).to have_received(:with_tool_options).with(calls: :one)
      end

      it "leaves temperature out for a model the registry says does not take it" do
        script_model({content: "ok"})
        WulinAgent.config.temperature = 0.7
        WulinAgent.config.thinking_effort = "high"
        allow(Rails.logger).to receive(:warn)

        described_class.new(user: admin).run("hi")

        expect(@chats.first).not_to have_received(:with_temperature)
        expect(@chats.first).to have_received(:with_thinking).with(effort: "high")
        expect(Rails.logger).to have_received(:warn).with(/gpt-6-luna does not take temperature/)
      end

      it "leaves out a thinking effort the model does not offer" do
        script_model({content: "ok"})
        WulinAgent.config.thinking_effort = "none"
        allow(Rails.logger).to receive(:warn)

        described_class.new(user: admin, model: "gpt-6.1-sol").run("hi")

        expect(@chats.first).not_to have_received(:with_thinking)
        expect(Rails.logger).to have_received(:warn).with(/gpt-6.1-sol takes thinking effort low\/.*, not none/)
      end

      it "sends both as set to a model the registry does not describe" do
        WulinAgent.config.temperature = 0.7
        WulinAgent.config.thinking_effort = "high"
        chat = RubyLLM.chat(model: "my-finetune", provider: :openai, assume_model_exists: true)

        described_class.new(user: admin).send(:apply_llm_options, chat)

        expect(chat.temperature).to eq(0.7)
        expect(chat.thinking).to eq(effort: :high)
      end
    end

    describe "prompt caching" do
      def cached_chat(model, provider)
        RubyLLM.chat(model: model, provider: provider, assume_model_exists: true).tap do |chat|
          allow(chat).to receive(:with_caching).and_call_original
        end
      end

      it "leaves OpenAI's own caching and routing as they are, even with a conversation key" do
        chat = cached_chat("gpt-6-luna", :openai)

        described_class.new(user: admin, cache_key: "wulin_agent:conversation:7").send(:apply_prompt_caching, chat)

        expect(chat).not_to have_received(:with_caching)
        expect(chat.headers).to be_blank
      end

      it "asks Anthropic to cache, without the key it refuses" do
        chat = cached_chat("claude-sonnet-5-5", :anthropic)

        described_class.new(user: admin, cache_key: "k").send(:apply_prompt_caching, chat)

        expect(chat).to have_received(:with_caching).with(ttl: "1h")
      end

      it "keeps an OpenRouter conversation on one upstream and marks only an Anthropic model for caching" do
        key = RubyLLM.config.openrouter_api_key
        RubyLLM.config.openrouter_api_key = "test-key"
        claude = cached_chat("anthropic/claude-sonnet-5-5", :openrouter)
        gpt = cached_chat("openai/gpt-6-luna", :openrouter)
        runner = described_class.new(user: admin, cache_key: "wulin_agent:conversation:7")

        runner.send(:apply_prompt_caching, claude)
        runner.send(:apply_prompt_caching, gpt)

        expect(claude).to have_received(:with_caching).with(ttl: "1h")
        expect(gpt).not_to have_received(:with_caching)
        expect([claude.headers, gpt.headers]).to all(eq("x-session-id" => "wulin_agent:conversation:7"))
        unkeyed = cached_chat("openai/gpt-6-luna", :openrouter)
        described_class.new(user: admin).send(:apply_prompt_caching, unkeyed)
        expect(unkeyed.headers).to be_blank
      ensure
        RubyLLM.config.openrouter_api_key = key
      end

      it "marks the end of the instructions for Anthropic only, kept as long" do
        script_model({content: "ok"}, {content: "ok"})

        described_class.new(user: admin, model: "claude-sonnet-5-5").run("hi")
        described_class.new(user: admin, model: "gpt-6-luna").run("hi")

        claude, gpt = @chats.map { |chat| chat.messages.find { |m| m.role == :system } }
        expect(claude.cache_until_here?).to be(true)
        expect(claude.cache_ttl).to eq("1h")
        expect(gpt.cache_until_here?).to be(false)
      end

      it "logs each response's input read from and written to the cache" do
        allow(Rails.logger).to receive(:info)
        tokens = RubyLLM::Tokens.new(input: 100, cache_read: 800, cache_write: 100, output: 20)
        message = RubyLLM::Message.new(role: :assistant, content: "ok", model: "gpt-6-luna", tokens: tokens)

        runner = described_class.new(user: admin)
        runner.send(:log_usage, message)

        expect(runner.input_tokens).to eq(1000)
        expect(Rails.logger).to have_received(:info)
          .with("[wulin_agent] usage model=gpt-6-luna input=1000 cache_read=800 cache_write=100 hit=80% output=20 thinking=0")
      end
    end

    it "tells the model when one tool has failed three times in a row, and leaves the next step to it" do
      failing = ->(id) { {content: "", tool_calls: [{id: id, name: "get_columns", arguments: {}}]} }
      requests = script_model(failing.call("c1"), failing.call("c2"), failing.call("c3"), failing.call("c4"),
        {content: "I could not read the columns."})

      reply = described_class.new(user: admin).run("Show the columns")

      expect(reply).to eq("I could not read the columns.")
      expect(@chats.first).not_to have_received(:with_tool_options).with(choice: :none)
      expect(tool_message(requests.last, "c2")).not_to have_key("notice")
      expect(tool_message(requests.last, "c3")["notice"]).to start_with("get_columns has failed 3 times in a row.")
      expect(tool_message(requests.last, "c4")["notice"]).to start_with("get_columns has failed 4 times in a row.")
    end

    it "counts again once another tool is called" do
      calls = [{content: "", tool_calls: [{id: "c1", name: "get_columns", arguments: {}}]},
        {content: "", tool_calls: [{id: "c2", name: "get_columns", arguments: {}}]},
        {content: "", tool_calls: [{id: "c3", name: "read_record", arguments: {}}]},
        {content: "", tool_calls: [{id: "c4", name: "get_columns", arguments: {}}]},
        {content: "Done."}]
      requests = script_model(*calls)

      described_class.new(user: admin).run("Show the columns")

      expect(%w[c1 c2 c3 c4].map { |id| tool_message(requests.last, id)["notice"] }).to all(be_nil)
    end

    it "replays a stored turn one round per tool call, in the order it happened" do
      history = [
        {role: :user, content: "How many people?"},
        {
          role: :assistant,
          content: "Let me check.\n\nThere are 2 people.",
          metadata: {
            "tool_calls" => [
              {"id" => "call_1", "name" => "list_grids", "arguments" => {}},
              {"id" => "call_2", "name" => "list_records", "arguments" => {"controller" => "people"}}
            ],
            "tool_results" => [
              {"id" => "call_1", "name" => "list_grids", "result" => [{"controller" => "people"}]},
              {"id" => "call_2", "name" => "list_records", "result" => {"total" => 2}}
            ],
            "parts" => [
              {"type" => "text", "text" => "Let me check."},
              {"type" => "tool_call", "id" => "call_1"},
              {"type" => "tool_call", "id" => "call_2"},
              {"type" => "text", "text" => "There are 2 people."}
            ]
          }
        }
      ]
      requests = script_model({content: "ok"})

      described_class.new(user: admin, history: history).run("And now?")

      replayed = requests.first.drop(1).map { |msg| [msg.role, msg.content.to_s, msg.tool_calls&.keys, msg.tool_call_id] }
      expect(replayed).to eq([
        [:user, "How many people?", nil, nil],
        [:assistant, "Let me check.", ["call_1"], nil],
        [:tool, [{"controller" => "people"}].to_json, nil, "call_1"],
        [:assistant, "", ["call_2"], nil],
        [:tool, {"total" => 2}.to_json, nil, "call_2"],
        [:assistant, "There are 2 people.", nil, nil],
        [:user, "And now?", nil, nil]
      ])
    end

    # A tool that raises ends the turn, so the call without a result is always
    # the turn's last: it cannot be replayed (a call needs its result), and the
    # text written before it stays after the previous round, before the error.
    it "replays a turn whose last tool raised without that call, keeping the text in order" do
      script_model(
        {chunks: ["Let me list the grids."], tool_calls: [{id: "call_1", name: "list_grids", arguments: {}}]},
        {chunks: ["Now the records."], tool_calls: [{id: "call_2", name: "list_records", arguments: {"controller" => "people"}}]}
      )
      allow_any_instance_of(WulinAgent::ToolSpec).to receive(:execute).and_wrap_original do |execute, *args, **options|
        raise "database gone" if execute.receiver.name == "list_records"
        execute.call(*args, **options)
      end
      writer = WulinAgent::DataStreamWriter.new(StringIO.new)
      begin
        described_class.new(user: admin).run("How many people?") { |event| writer.write(event) }
      rescue RuntimeError => e
        writer.write(type: :error_text, content: "Error : #{e.message}")
      end

      expect(writer.metadata["parts"].map { |part| (part["type"] == "text") ? part["text"] : part["id"] })
        .to eq(["Let me list the grids.", "call_1", "Now the records.", "call_2", "Error : database gone"])
      expect(writer.metadata["tool_results"].map { |result| result["id"] }).to eq(["call_1"])

      history = [
        {role: :user, content: "How many people?"},
        {role: :assistant, content: writer.assistant_text, metadata: writer.metadata}
      ]
      requests = script_model({content: "ok"})
      described_class.new(user: admin, history: history).run("Try again")

      replayed = requests.first.drop(1).map { |msg| [msg.role, msg.content.to_s, msg.tool_calls&.keys] }
      expect(replayed).to eq([
        [:user, "How many people?", nil],
        [:assistant, "Let me list the grids.", ["call_1"]],
        [:tool, requests.first.find { |msg| msg.tool_call_id == "call_1" }.content.to_s, nil],
        [:assistant, "Now the records.\n\nError : database gone", nil],
        [:user, "Try again", nil]
      ])
    end

    it "replays a turn stored before parts existed as one round, as before" do
      history = [
        {role: :user, content: "How many people?"},
        {
          role: :assistant,
          content: "There are 2 people.",
          metadata: {
            "tool_calls" => [{"id" => "call_1", "name" => "list_records", "arguments" => {"controller" => "people"}}],
            "tool_results" => [{"id" => "call_1", "name" => "list_records", "result" => {"total" => 2}}]
          }
        }
      ]
      requests = script_model({content: "ok"})

      described_class.new(user: admin, history: history).run("And now?")

      replayed = requests.first.drop(1).map { |msg| [msg.role, msg.content.to_s, msg.tool_calls&.keys] }
      expect(replayed.first(3)).to eq([
        [:user, "How many people?", nil],
        [:assistant, "There are 2 people.", ["call_1"]],
        [:tool, {"total" => 2}.to_json, nil]
      ])
    end

    it "sends the system prompt and the whole history it was given" do
      history = (1..60).map { |i| {role: :user, content: "msg #{i}"} }
      requests = script_model({content: "ok"})

      described_class.new(user: admin, history: history).run("next")

      asked = requests.first
      expect(asked.first.role).to eq(:system)
      expect(asked.drop(1).map(&:content)).to eq(history.map { |m| m[:content] } + ["next"])
    end

    it "yields text_delta and done events when a block is given" do
      script_model({content: "Done.", chunks: ["There ", "are 2."]})

      events = []
      response = described_class.new(user: admin).run("How many people?") { |event| events << event }

      expect(response).to eq("Done.")
      expect(events).to eq(
        [
          {type: :text_delta, content: "There "},
          {type: :text_delta, content: "are 2."},
          {type: :done}
        ]
      )
    end

    it "replays a stored tool turn as the bytes the model was sent, so its prompt cache still matches" do
      conversation = WulinAgent::Conversation.create!(user: admin)
      sent = ->(messages) {
        messages.map do |m|
          [m.role, m.content.to_s, m.tool_calls&.values&.map { |c| [c.id, c.name, c.arguments.to_json, c.thought_signature] },
            m.model, m.thinking&.text, m.thinking&.signature, m.raw_reasoning.to_json,
            m.ruby_llm_usage_entries.map { |entry| [entry.provider, entry.model, entry.status] }]
        end
      }
      first_turn = script_model(
        {tool_calls: [{id: "call_1", name: "list_records", arguments: {"offset" => 0, "controller" => "people"},
                       thought_signature: "sig-g"}],
         model: "claude-sonnet-5-5", thinking: "", thinking_signature: "sig-a",
         raw_reasoning: {"anthropic" => [{"type" => "redacted_thinking", "data" => "sig-a"}]}},
        {content: "There are 0 people."}
      )
      writer = WulinAgent::DataStreamWriter.new(StringIO.new)
      conversation.messages.create!(role: "user", content: "How many people?")
      reply = described_class.new(user: admin).run("How many people?") { |event| writer.write(event) }
      conversation.messages.create!(role: "assistant", content: reply, metadata: writer.metadata)

      second_turn = script_model({content: "OK"})
      described_class.new(user: admin, history: conversation.reload.history_for_runner).run("Thanks")

      live = sent.call(first_turn.last)
      expect(sent.call(second_turn.first).first(live.size)).to eq(live)
      expect(live[-2].values_at(2, 3, 5, 6)).to eq([[["call_1", "list_records", '{"offset":0,"controller":"people"}', "sig-g"]],
        "claude-sonnet-5-5", "sig-a", '{"anthropic":[{"type":"redacted_thinking","data":"sig-a"}]}'])
      expect(live.last[1]).to start_with('{"rows":[],"count":50,')
    end

    it "runs a read tool and yields correlated tool_call and tool_result events" do
      script_model(
        {tool_calls: [{id: "call_abc", name: "list_records", arguments: {"controller" => "people", "offset" => 0}}]},
        {content: "There are 0 people.", chunks: ["Checking..."]}
      )

      events = []
      described_class.new(user: admin).run("How many people?") { |event| events << event }

      expect(events).to include(
        hash_including(type: :tool_call, id: "call_abc", name: "list_records"),
        hash_including(type: :tool_result, id: "call_abc", name: "list_records"),
        {type: :text_delta, content: "Checking..."},
        {type: :done}
      )
    end

    it "pauses before a write tool, issues an approval grant and does not run it" do
      script_model(
        {tool_calls: [{id: "call_create", name: "create_record",
                       arguments: {"controller" => "people", "attributes" => {"first_name" => "AMOGUS"}}}]}
      )

      events = []
      response = described_class.new(user: admin).run("create AMOGUS") { |event| events << event }

      expect(response).to eq("")
      expect(events).to include(hash_including(type: :tool_call, id: "call_create", name: "create_record"))
      result = events.find { |event| event[:type] == :tool_result }
      expect(result).to include(id: "call_create", name: "create_record")
      expect(result[:result]).to include("status" => "approval_required", "tool" => "create_record")
      expect(result[:result].dig("form", "schema", "properties", "attributes", "properties", "first_name", "type")).to eq("string")
      expect(WulinAgent::Approvals.fetch!(result[:approval_token], user_id: admin.id))
        .to include(tool: "create_record", tool_call_id: "call_create")
      expect(Person.where(first_name: "AMOGUS")).to be_empty
      expect(events).not_to include(hash_including(type: :text_delta))
      expect(events.last).to eq(type: :done)
    end
  end

  describe "#run_approved" do
    it "runs an approved call to a conversation's own tool, as confirm_all asks for every tool" do
      conversation = WulinAgent::Conversation.create!(user: admin)
      file = conversation.messages.create!(role: "user", content: "see", metadata: {"archive_id" => "a1", "archive_filename" => "f.md"})
      allow(WulinAgent::ArchiveService).to receive(:available?).and_return(true)
      allow(WulinAgent::ArchiveService).to receive(:build_context).and_return("text" => "file text")
      arguments = {"message_id" => file.id}
      token = WulinAgent::Approvals.issue!(tool: "read_attachment", params: arguments, user_id: admin.id, tool_call_id: "call_1").token
      requests = script_model({content: "Read."})

      described_class.new(user: admin, approval_mode: :confirm_all, conversation: conversation,
        history: paused_turn("call_1", "read_attachment", arguments, token)).run_approved(token: token)

      expect(tool_message(requests.first, "call_1")).to include("text" => "file text")
    end

    it "records the answer to a call that was summarized away, without asking the model" do
      token = WulinAgent::Approvals.issue!(tool: "destroy_record", params: {}, user_id: admin.id, tool_call_id: "call_old").token
      script_model

      events = []
      response = described_class.new(user: admin, history: [{role: :user, content: "later"}]).run_rejected(token: token) { |event| events << event }

      expect(response).to eq("")
      expect(events.map { |event| event[:type] }).to eq([:tool_result, :done])
    end

    it "executes the approved tool and streams the follow-up response" do
      alice = Person.create!(first_name: "Alice", last_name: "Martin")
      arguments = {"controller" => "people", "id" => alice.id}
      token = WulinAgent::Approvals.issue!(tool: "destroy_record", params: arguments, user_id: admin.id, tool_call_id: "call_1").token
      requests = script_model({content: "Done.", chunks: ["OK"]})

      events = []
      runner = described_class.new(user: admin, history: paused_turn("call_1", "destroy_record", arguments, token))
      response = runner.run_approved(token: token) { |event| events << event }

      expect(Person.find_by(id: alice.id)).to be_nil
      expect(response).to eq("Done.")
      result = {"success" => true, "receipt" => {"version" => 1, "operation" => "destroy", "resource" => "Person", "id" => alice.id}}
      expect(events).to include(
        {type: :tool_result, id: "call_1", name: "destroy_record", result: result},
        {type: :text_delta, content: "OK"},
        {type: :done}
      )
      expect(tool_message(requests.first, "call_1")).to eq(result)
    end

    it "settles the paused call of a turn stored with its parts" do
      alice = Person.create!(first_name: "Alice", last_name: "Martin")
      arguments = {"controller" => "people", "id" => alice.id}
      token = WulinAgent::Approvals.issue!(tool: "destroy_record", params: arguments, user_id: admin.id, tool_call_id: "call_1").token
      history = paused_turn("call_1", "destroy_record", arguments, token)
      history.last[:content] = "I'll delete Alice."
      history.last[:metadata]["parts"] = [{"type" => "text", "text" => "I'll delete Alice."}, {"type" => "tool_call", "id" => "call_1"}]
      requests = script_model({content: "Done."})

      described_class.new(user: admin, history: history).run_approved(token: token)

      expect(Person.find_by(id: alice.id)).to be_nil
      assistant = requests.first.find { |msg| msg.role == :assistant && msg.tool_calls&.key?("call_1") }
      expect(assistant.content.to_s).to eq("I'll delete Alice.")
      expect(tool_message(requests.first, "call_1")).to eq("success" => true,
        "receipt" => {"version" => 1, "operation" => "destroy", "resource" => "Person", "id" => alice.id})
    end

    it "runs the tool with the params the user confirmed" do
      Person.create!(first_name: "Alice", last_name: "Martin")
      proposed = {"controller" => "people", "attributes" => {"first_name" => "Bob"}}
      token = WulinAgent::Approvals.issue!(tool: "create_record", params: proposed, user_id: admin.id, tool_call_id: "call_1").token
      requests = script_model({content: "Created."})

      runner = described_class.new(user: admin, history: paused_turn("call_1", "create_record", proposed, token))
      events = []
      runner.run_approved(token: token, params: {"controller" => "people", "attributes" => {"first_name" => "Carol"}}) { |event| events << event }
      expect(events.first[:executed_arguments]).to eq("controller" => "people", "attributes" => {"first_name" => "Carol"})

      expect(Person.where(first_name: "Carol")).to exist
      expect(Person.where(first_name: "Bob")).not_to exist
      call = requests.first.find { |message| message.tool_calls&.key?("call_1") }.tool_calls["call_1"]
      expect(call.arguments.dig("attributes", "first_name")).to eq("Carol")
    end

    it "blocks a model correction of a user-edited field before another approval is requested" do
      person = Person.create!(first_name: "Intent", job: "Developer")
      proposed = {"controller" => "people", "id" => person.id, "attributes" => {"job" => "Developer"}}
      confirmed = proposed.merge("attributes" => {"job" => "Designer"})
      token = WulinAgent::Approvals.issue!(tool: "update_record", params: proposed, user_id: admin.id, tool_call_id: "edited").token
      requests = script_model(
        {tool_calls: [{id: "reverse", name: "update_record", arguments: proposed}]},
        {content: "Created with your confirmed values."}
      )
      runner = described_class.new(user: admin, history: paused_turn("edited", "update_record", proposed, token))
      events = []
      expect { runner.run_approved(token: token, params: confirmed) { |event| events << event } }
        .not_to change(WulinAgent::ApprovalGrant, :count)
      expect(person.reload.job).to eq("Designer")
      expect(tool_message(requests.first, "edited").dig("approval_decision", "confirmed_arguments")).to eq(confirmed)
      expect(tool_message(requests.last, "reverse")).to include("code" => "confirmed_edit_conflict")
      expect(events.any? { |event| event.dig(:result, "status") == "approval_required" }).to be(false)
    end

    it "allows a new explicit user request to change a previously confirmed field" do
      person = Person.create!(first_name: "Intent", job: "Designer")
      proposed = {"controller" => "people", "id" => person.id, "attributes" => {"job" => "Developer"}}
      confirmed = proposed.merge("attributes" => {"job" => "Designer"})
      result = WulinAgent::ConfirmedEdits.new.record("update_record", proposed, confirmed, {"success" => true})
      history = paused_turn("previous", "update_record", confirmed, "unused")
      history.last[:metadata]["tool_results"].first["result"] = result
      script_model({tool_calls: [{id: "new", name: "update_record", arguments: proposed}]}, {content: "Updated."})
      runner = described_class.new(user: admin, history: history, approval_mode: :auto)
      runner.run("Change the role to Developer now")
      expect(person.reload.job).to eq("Developer")
    end

    it "does not run an expired request, and tells the model and the client so" do
      alice = Person.create!(first_name: "Alice", last_name: "Martin")
      arguments = {"controller" => "people", "id" => alice.id}
      token = WulinAgent::Approvals.issue!(tool: "destroy_record", params: arguments, user_id: admin.id, tool_call_id: "call_1").token
      requests = script_model({content: "That request expired."})

      events = []
      travel WulinAgent::Approvals::TTL + 1.second do
        runner = described_class.new(user: admin, history: paused_turn("call_1", "destroy_record", arguments, token))
        runner.run_approved(token: token) { |event| events << event }
      end

      expect(Person.find_by(id: alice.id)).to eq(alice)
      expiry = WulinAgent::Approvals.expiry_result(tool: "destroy_record")
      expect(events.first).to eq(type: :tool_result, id: "call_1", name: "destroy_record", result: expiry)
      expect(tool_message(requests.first, "call_1")).to eq(expiry)
    end

    it "answers with an error when the tool is no longer available to the user" do
      token = WulinAgent::Approvals.issue!(tool: "destroy_record", params: {"controller" => "people", "id" => 1},
        user_id: admin.id, tool_call_id: "call_1").token
      requests = script_model({content: "It is no longer available."})
      allow(WulinAgent::ToolRegistry).to receive(:find).with("destroy_record", admin).and_return(nil)

      events = []
      described_class.new(user: admin, history: paused_turn("call_1", "destroy_record", {}, token))
        .run_approved(token: token) { |event| events << event }

      expect(events.first).to include(type: :tool_result, id: "call_1", result: {"error" => a_string_including("no longer available")})
      expect(tool_message(requests.first, "call_1")).to include("error")
    end

    it "raises when the token is invalid" do
      script_model
      runner = described_class.new(user: admin)

      expect { runner.run_approved(token: "bad") }.to raise_error(WulinAgent::Approvals::UnknownToken)
    end

    it "claims the grant before a tool runs and cannot replay it after a model failure" do
      token = WulinAgent::Approvals.issue!(tool: "list_grids", params: {}, user_id: admin.id, tool_call_id: "call_1").token
      script_model({raise: "model unavailable"})
      spec = WulinAgent::ToolRegistry.find("list_grids", admin)
      allow(WulinAgent::ToolRegistry).to receive(:find).with("list_grids", admin).and_return(spec)
      expect(spec).to receive(:execute).once.and_wrap_original do |execute, *args, **options|
        expect(WulinAgent::Approvals.fetch!(token, user_id: admin.id)).to be_nil
        execute.call(*args, **options)
      end
      runner = described_class.new(user: admin, history: paused_turn("call_1", "list_grids", {}, token))

      expect { runner.run_approved(token: token) }.to raise_error("model unavailable")
      expect { runner.run_approved(token: token) }.to raise_error(WulinAgent::Approvals::UnknownToken)
    end

    it "executes tools that require no params" do
      token = WulinAgent::Approvals.issue!(tool: "list_grids", params: {}, user_id: admin.id, tool_call_id: "call_1").token
      script_model({content: "Done."})

      events = []
      runner = described_class.new(user: admin, history: paused_turn("call_1", "list_grids", {}, token))
      response = runner.run_approved(token: token) { |event| events << event }

      expect(response).to eq("Done.")
      expect(events).to include(hash_including(type: :tool_result, name: "list_grids"))
    end

    it "continues the agent turn and pauses again at the next write" do
      alice = Person.create!(first_name: "Alice", last_name: "Martin")
      token = WulinAgent::Approvals.issue!(tool: "list_records", params: {"controller" => "people"},
        user_id: admin.id, tool_call_id: "call_list").token
      script_model(
        {tool_calls: [{id: "call_destroy", name: "destroy_record", arguments: {"controller" => "people", "id" => alice.id}}]}
      )

      events = []
      history = paused_turn("call_list", "list_records", {"controller" => "people"}, token)
      response = described_class.new(user: admin, history: history).run_approved(token: token) { |event| events << event }

      expect(response).to eq("")
      expect(events).to include(
        hash_including(type: :tool_result, id: "call_list", name: "list_records"),
        hash_including(type: :tool_call, id: "call_destroy", name: "destroy_record"),
        hash_including(type: :tool_result, id: "call_destroy", name: "destroy_record",
          approval_token: a_kind_of(String), approval_expires_at: a_string_matching(/\A\d{4}-\d{2}-\d{2}T/))
      )
      expect(Person.find_by(id: alice.id)).to eq(alice)
      expect(events).not_to include(hash_including(type: :text_delta))
    end
  end

  describe "#run_rejected" do
    it "invalidates the token, tells the model, and streams the follow-up response" do
      alice = Person.create!(first_name: "Alice", last_name: "Martin")
      arguments = {"controller" => "people", "id" => alice.id}
      token = WulinAgent::Approvals.issue!(tool: "destroy_record", params: arguments, user_id: admin.id, tool_call_id: "call_1").token
      requests = script_model({content: "Understood.", chunks: ["OK"]})

      events = []
      runner = described_class.new(user: admin, history: paused_turn("call_1", "destroy_record", arguments, token))
      response = runner.run_rejected(token: token) { |event| events << event }

      expect(Person.find_by(id: alice.id)).to eq(alice)
      expect(response).to eq("Understood.")
      rejection = WulinAgent::Approvals.rejection_result(tool: "destroy_record", reason: "User declined destroy_record")
      expect(events).to eq([
        {type: :tool_result, id: "call_1", name: "destroy_record", result: rejection},
        {type: :text_delta, content: "OK"},
        {type: :done}
      ])
      expect(tool_message(requests.first, "call_1")).to eq(rejection)
      expect(WulinAgent::Approvals.pending_expiry(token, user_id: admin.id)).to be_nil
    end

    it "uses a custom rejection reason" do
      token = WulinAgent::Approvals.issue!(tool: "destroy_record", params: {"controller" => "people", "id" => 1},
        user_id: admin.id, tool_call_id: "call_1").token
      requests = script_model({content: "OK"})

      runner = described_class.new(user: admin,
        history: paused_turn("call_1", "destroy_record", {"controller" => "people", "id" => 1}, token))
      runner.run_rejected(token: token, reason: "No thanks")

      expect(tool_message(requests.first, "call_1")).to include("status" => "rejected", "reason" => "No thanks")
    end

    it "records a dismissed expired request as expired, not declined" do
      arguments = {"controller" => "people", "id" => 1}
      token = WulinAgent::Approvals.issue!(tool: "destroy_record", params: arguments, user_id: admin.id, tool_call_id: "call_1").token
      requests = script_model({content: "OK"})

      events = []
      travel WulinAgent::Approvals::TTL + 1.second do
        described_class.new(user: admin, history: paused_turn("call_1", "destroy_record", arguments, token))
          .run_rejected(token: token, reason: "Expired") { |event| events << event }
      end

      expect(events.first).to include(type: :tool_result, result: WulinAgent::Approvals.expiry_result(tool: "destroy_record"))
      expect(tool_message(requests.first, "call_1")).to include("status" => "expired")
    end

    it "raises when the token is invalid" do
      script_model
      runner = described_class.new(user: admin)

      expect { runner.run_rejected(token: "bad") }.to raise_error(WulinAgent::Approvals::UnknownToken)
    end
  end
  it "resolves durable edit state before replaying an original proposal to the model" do
    runner = described_class.new(user: admin)
    chat = double("replay chat")
    original = {"display" => "edit_draft", "id" => "draft", "status" => "draft"}
    current = original.merge("status" => "committed")
    expect(WulinAgent::EditDrafts).to receive(:current_result).with(original, user: admin).and_return(current)
    expect(chat).to receive(:add_message).with(role: :tool, content: WulinAgent::ToolAdapter.canonical(current).to_json, tool_call_id: "prepare")
    runner.send(:replay_tool_result!, chat, {"id" => "prepare"}, {"result" => original})
  end
  describe "OpenUI composition" do
    let(:analysis) do
      WulinAgent::AnalysisResult.build(title: "Count", rows: [{id: "a", label: "A", value: 2}],
        dimension: {type: "nominal"}, measure: {additive: true},
        scope: {source: "example", coverage: "complete", description: "Authorized rows"})
    end

    it "captures tool results as references and composes them without duplicating datasets in arguments" do
      spec = WulinAgent::ToolSpec.new(name: "host_analysis", controller: :host, operation: "analyze", mutating: false,
        params_schema: {}, callable: ->(*) { analysis })
      allow(WulinAgent::ToolRegistry).to receive(:for).with(admin).and_return([spec])
      script_model({tool_calls: [{id: "data-1", name: "host_analysis", arguments: {}}]},
        {tool_calls: [{id: "ui-1", name: "present_openui", arguments: {ui: 'root = Stack([DataTable("data-1")])', references: ["data-1"]}}]},
        {content: "Ready."})
      events = []
      described_class.new(user: admin).run("Show a summary") { |event| events << event }
      results = events.select { |e| e[:type] == :tool_result }
      expect(results.first[:result]["ui_ref"]).to eq("data-1")
      expect(results.last[:result]["display"]).to eq("openui")
      expect(results.last[:result].dig("sources", "data-1", "dataset", "total")).to eq(2)
    end

    it "does not expose raw chart points with OpenUI enabled or disabled" do
      [true, false].each do |enabled|
        allow(WulinAgent.config).to receive(:openui_enabled).and_return(enabled)
        names = described_class.new(user: admin).tool_specs.map(&:name)
        expect(names).not_to include("render_chart")
        expect(names).to include("analyze_grid")
      end
    end

    it "reuses identical draft preparation in the same turn without another host call" do
      calls = 0
      draft = {"display" => "edit_draft", "id" => "draft-1"}
      spec = WulinAgent::ToolSpec.new(name: "host_prepare", params_schema: {}, callable: ->(*) {
        calls += 1
        draft
      })
      allow(WulinAgent::ToolRegistry).to receive(:for).with(admin).and_return([spec])
      runner = described_class.new(user: admin)
      runner.instance_variable_set(:@current_tool_call, Struct.new(:id).new("prepare-1"))
      tool = runner.tool_specs.find { |t| t.name == "host_prepare" }
      first = tool.execute({"record" => "a"}, admin)
      runner.instance_variable_set(:@current_tool_call, Struct.new(:id).new("prepare-2"))
      expect(tool.execute({"record" => "a"}, admin)).to eq(first)
      expect(calls).to eq(1)
      expect(runner.ui_sources.keys).to eq(["prepare-1"])
    end

    it "keeps OpenUI tools out of older clients and the MCP tool registry" do
      previous = WulinAgent.config.openui_enabled
      WulinAgent.config.openui_enabled = false
      expect(described_class.new(user: admin).tools.map(&:name)).not_to include("present_openui")
      expect(WulinAgent::ToolRegistry.for(admin).map(&:name)).not_to include("present_openui")
    ensure
      WulinAgent.config.openui_enabled = previous
    end
  end
end
