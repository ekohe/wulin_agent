# frozen_string_literal: true

require "rails_helper"

RSpec.describe WulinAgent::ContextCompactor do
  let(:user) { User.create!(email: "compact-#{SecureRandom.hex(4)}@example.com") }
  let(:conversation) { WulinAgent::Conversation.create!(user: user) }
  let(:asked) { [] }

  before do
    allow(WulinAgent.config).to receive(:context_token_budget).and_return(1000)
    summarizer = instance_double(RubyLLM::Chat)
    allow(RubyLLM).to receive(:chat).and_return(summarizer)
    allow(summarizer).to receive(:with_instructions).and_return(summarizer)
    allow(summarizer).to receive(:ask) do |transcript|
      asked << transcript
      raise @summary_error if @summary_error

      instance_double(RubyLLM::Message, content: "the summary")
    end
  end

  def fill(turns, text: "x" * 60)
    turns.times do |i|
      conversation.messages.create!(role: "user", content: "question #{i} #{text}")
      conversation.messages.create!(role: "assistant", content: "answer #{i} #{text}")
    end
  end

  def measured(tokens)
    conversation.messages.create!(role: "assistant", content: "measured", metadata: {"input_tokens" => tokens})
  end

  def ask(text = "now")
    conversation.messages.create!(role: "user", content: text)
    described_class.new(conversation).call
  end

  def sent
    conversation.reload.history_for_runner.map { |entry| entry[:content] }
  end

  it "leaves the conversation as it is while the coming request fits the budget" do
    fill(10)
    measured(990)

    expect(ask).to be(false)
    expect(asked).to be_empty
    expect(conversation.reload).to have_attributes(context_start_message_id: nil, context_summary: nil)
    expect(sent.size).to eq(22)
  end

  it "summarizes the earlier messages and starts at the user message that leaves half the budget free" do
    fill(10, text: "x" * 240)
    measured(1800)

    expect(ask).to be(true)

    start = conversation.messages.find(conversation.reload.context_start_message_id)
    expect(start).to have_attributes(role: "user", content: a_string_starting_with("question 8"))
    expect(conversation.context_summary).to eq("the summary")
    expect(asked.first).to include("User: question 0").and include("Assistant: answer 0")
    expect(asked.first).not_to include(start.content)
    expect(sent.first(3)).to eq([
      "#{WulinAgent::Conversation::SUMMARY_INTRODUCTION}\n\nthe summary",
      WulinAgent::Conversation::SUMMARY_ACKNOWLEDGEMENT,
      start.content
    ])
  end

  it "keeps the start and the summary where they are on the turns that follow" do
    fill(10)
    measured(1001)
    ask
    start = conversation.reload.context_start_message_id
    conversation.messages.create!(role: "assistant", content: "ok")

    expect(ask("next")).to be(false)
    expect(asked.size).to eq(1)
    expect(conversation.reload.context_start_message_id).to eq(start)
  end

  it "counts what was stored since the last measured request: a new message alone can pass the budget" do
    fill(2)
    measured(400)

    expect(ask("y" * 3000)).to be(true)
    expect(sent.last).to eq("y" * 3000)
    expect(sent.size).to eq(3)
  end

  it "counts a turn that failed before it could be measured, with the tool results it had read" do
    fill(2)
    measured(400)
    conversation.messages.create!(role: "user", content: "list everything")
    conversation.messages.create!(role: "assistant", content: "error", metadata: {
      "tool_calls" => [{"id" => "c1", "name" => "list_records", "arguments" => {"grid" => "people"}}],
      "tool_results" => [{"id" => "c1", "name" => "list_records", "result" => {"rows" => ["z" * 6000]}}]
    })

    expect(ask("try again")).to be(true)
    expect(sent.last(1)).to eq(["try again"])
    expect(sent.size).to eq(3)
    expect(asked.first).to include("Tool list_records(").and include("User: list everything")
    expect(asked.first.size).to be < 6000
  end

  it "counts an attachment's text, which is stored outside its message" do
    fill(2)
    measured(400)
    conversation.messages.create!(role: "user", content: "see file", metadata: {"archive_id" => "a1", "archive_filename" => "big.md"})
    conversation.messages.create!(role: "assistant", content: "read it")
    measured(400)
    allow(WulinAgent::ArchiveService).to receive(:build_context)
      .with(archive_id: "a1", user: user).and_return("injected_chars" => 9000)

    expect(ask).to be(false)

    conversation.messages.where(content: "measured").last.update!(metadata: {"input_tokens" => 3400})
    expect(ask("again")).to be(true)
    expect(sent.last).to eq("again")
    expect(sent).not_to include("see file")
    expect(asked.first).to include("[attached: big.md]")
  end

  it "folds the summary there was into the next one" do
    fill(10)
    measured(1001)
    ask
    fill(10)
    measured(1001)

    expect(ask("later")).to be(true)
    expect(asked.last).to start_with("Summary of the conversation before these messages:\nthe summary")
  end

  it "moves the start all the same when the summary cannot be written" do
    @summary_error = StandardError.new("down")
    fill(10)
    measured(1001)

    expect(ask).to be(true)
    expect(conversation.reload.context_start_message_id).to be_present
    expect(conversation.context_summary).to be_nil
    expect(sent.size).to be < 21
  end

  it "estimates a conversation no request has measured from its stored bytes" do
    fill(2)
    conversation.messages.create!(role: "assistant", content: "x" * 8000)

    expect(ask("last")).to be(true)
    expect(sent.last(1)).to eq(["last"])
    expect(sent.size).to eq(3)
  end
end
