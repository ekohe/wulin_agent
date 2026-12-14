# frozen_string_literal: true

require "ruby_llm"
require "wulin_agent/tool_adapter"
require "wulin_agent/tool_registry"

module WulinAgent
  class Runner
    # After this many failures of one tool in a row, its result says so, and
    # the model decides what to do with it. 118 recorded turns never had more
    # than 2.
    FAILURES_BEFORE_NOTICE = 3

    # Anthropic's default of 5 minutes is shorter than a pause between turns.
    ANTHROPIC_CACHE_TTL = "1h"

    # The last request's input tokens, for ContextCompactor.
    attr_reader :input_tokens

    # history: sent whole; Conversation#history_for_runner decides where it starts.
    # cache_key: keeps a conversation on one OpenRouter upstream and its cache.
    # conversation: lets the model read back its earlier attachments.
    def initialize(user:, model: nil, approval_mode: :confirm_writes, history: [], cache_key: nil, conversation: nil)
      @user = user
      @model = model
      @approval_mode = approval_mode
      @history = history
      @cache_key = cache_key
      @conversation = conversation
    end

    def run(message, archive_id: nil, &block)
      @on_event = block
      payload = ArchiveService.enrich_message(message, archive_id: archive_id, user: @user)
      response = chat.ask(payload) { |chunk| emit_text_delta(chunk) }
      paused = pause_for_approval!
      emit(type: :done)
      paused ? "" : response.content
    ensure
      @on_event = nil
    end

    def run_approved(token:, params: nil, &block)
      @on_event = block
      claim = Approvals.claim!(token, user_id: @user.id)
      return answer_pending_call(claim.grant, Approvals.expiry_result(tool: claim.grant[:tool])) if claim.expired?

      grant = claim.grant
      spec = find_spec(grant[:tool])
      # Gone since the pause, its grid permission revoked or the tool removed.
      return answer_pending_call(grant, {"error" => "#{grant[:tool]} is no longer available to you, so it did not run."}) unless spec

      raw = params || grant[:params] || {}
      raw = raw.to_unsafe_h if raw.respond_to?(:to_unsafe_h)
      final_params = raw.deep_stringify_keys
      result = spec.execute(final_params, @user, approval_mode: @approval_mode, approved: true)

      answer_pending_call(grant, result)
    ensure
      @on_event = nil
    end

    def run_rejected(token:, reason: nil, &block)
      @on_event = block
      claim = Approvals.claim!(token, user_id: @user.id)
      grant = claim.grant
      result =
        if claim.expired?
          Approvals.expiry_result(tool: grant[:tool])
        else
          Approvals.rejection_result(tool: grant[:tool], reason: reason.presence || "User declined #{grant[:tool]}")
        end

      answer_pending_call(grant, result)
    ensure
      @on_event = nil
    end

    def tools
      @tools ||= ToolAdapter.build(
        ToolRegistry.for(@user) + conversation_specs,
        user: @user,
        approval_mode: @approval_mode
      )
    end

    def messages
      chat.messages
    end

    def reset!
      @chat = nil
      @tools = nil
    end

    private

    # The tools of this conversation, outside the registry.
    def conversation_specs
      @conversation_specs ||= @conversation ? AttachmentTools.build(@conversation) : []
    end

    def find_spec(name)
      ToolRegistry.find(name, @user) || conversation_specs.find { |spec| spec.name == name }
    end

    def chat
      @chat ||= build_chat
    end

    def build_chat
      Rails.logger.info("[wulin_agent] model=#{resolved_model} provider=#{WulinAgent.provider || "direct"}")

      chat = RubyLLM.chat(**WulinAgent.chat_options(resolved_model))
      chat = apply_llm_options(chat)
      chat = apply_prompt_caching(chat)
      chat = chat
        .with_tools(*tools)
        .with_tool_options(calls: :one)
        .with_instructions(system_prompt, cache_until_here: anthropic?(chat.model) && {ttl: ANTHROPIC_CACHE_TTL})
        .before_tool_call { |tc| emit_tool_call(tc) }
        .after_tool_result { |result| emit_tool_result(result) }
        .after_message { |message| log_usage(message) }
      @history.each { |msg| replay_message!(chat, msg) }
      chat
    end

    # OpenAI and Gemini cache the shared prefix on their own; a per-conversation
    # prompt_cache_key would only split it. Anthropic caches up to a mark: one
    # at the request's end, and one after the instructions (build_chat), which
    # a long conversation's end is too far from to find.
    def apply_prompt_caching(chat)
      if chat.model.provider.to_s == "openrouter" && @cache_key.present?
        chat = chat.with_headers("x-session-id" => @cache_key)
      end
      anthropic?(chat.model) ? chat.with_caching(ttl: ANTHROPIC_CACHE_TTL) : chat
    end

    def anthropic?(model)
      model.provider.to_s == "anthropic" || (model.provider.to_s == "openrouter" && model.id.start_with?("anthropic/"))
    end

    # One line per model response, to follow the cache hit rate.
    def log_usage(message)
      return unless message.role == :assistant

      tokens = message.tokens
      read, written = tokens.cache_read.to_i, tokens.cache_write.to_i
      total = tokens.input.to_i + read + written
      @input_tokens = total if total.positive?
      hit = total.positive? ? "#{(100.0 * read / total).round}%" : "n/a"
      Rails.logger.info("[wulin_agent] usage model=#{message.model || resolved_model} input=#{total} " \
                        "cache_read=#{read} cache_write=#{written} hit=#{hit} output=#{tokens.output.to_i} " \
                        "thinking=#{tokens.thinking.to_i}")
    end

    # ruby_llm sends both options as set. A model the registry says cannot
    # take one would fail every turn, so leave it out and say why; a model the
    # registry does not describe gets the option as configured.
    def apply_llm_options(chat)
      config = WulinAgent.config
      model = chat.model

      unless config.temperature.nil?
        if model.metadata[:temperature] == false
          Rails.logger.warn("[wulin_agent] #{model.id} does not take temperature; not sent")
        else
          chat = chat.with_temperature(config.temperature)
        end
      end

      if (effort = config.thinking_effort.presence)
        efforts = model.reasoning_option_values(:effort)
        if efforts.any? && !efforts.include?(effort.to_s)
          Rails.logger.warn("[wulin_agent] #{model.id} takes thinking effort #{efforts.join("/")}, not #{effort}; not sent")
        else
          chat = chat.with_thinking(effort: effort)
        end
      end

      chat
    end

    def resolved_model
      @model.presence || RubyLLM.config.default_model
    end

    def system_prompt
      [base_system_prompt, knowledge_prompt_section, skill_prompt_section].compact.join
    end

    def base_system_prompt
      <<~PROMPT.strip
        You are a Wulin Master assistant. Use the available tools to read and
        modify grid data.

        Workflow:
        - Use the domain acronyms below when present. For other terms, call
          knowledge_search before querying grids.
        - Call list_grids to discover tables.
        - Call get_columns before create, update, or filtering.
        - Use controller names exactly as returned by list_grids.
        - Call only ONE tool at a time. Never request multiple tool calls in a
          single turn: issue one tool call, wait for its result, then decide the
          next one. This is required for write actions (create, update, delete)
          that need user approval, even when the user asks for several at once.

        User approval:
        - Write tools may pause for user approval before running.
        - If a tool result has status "rejected", the user declined that action.
          Do not retry that tool or call other tools. Reply in text only and
          briefly acknowledge what was not done.
        - If a tool result has status "expired", the request timed out before
          the user answered and the tool did not run. Do not retry it on your
          own; say so and offer to prepare it again.

        To search or filter records, call list_records with a filters array.
        Each filter needs column (from get_columns, must be filterable), value,
        and optionally operator: equals (exact on numbers/ids; text prefix only),
        starts_with (text prefix), include or contains (substring), not_equals, exclude,
        gte/lte/gt/lt (numeric columns only), between (value_from and value_to, numeric only).
        Date/datetime ranges are not supported — use sort_col and pagination.
        Combine multiple filters to narrow results. Use sort_col and sort_dir to order.
        When listing many records, pass fields with only the columns you need for triage
        (get_columns lists every column; host defaults may omit some from list_records until
        you name them in fields). Pass omit_columns: [] to list all columns. Use read_record
        with id or ids for full row detail (one or more records).

        To show a chart or visualization: first fetch rows with list_records, aggregate
        or count them YOURSELF, then call render_chart with the computed data array
        (each point: {label, value}, plus optional series for grouped/multi charts).
        Choose bar for comparisons, line for trends over time, pie for proportions.
        Never call render_chart with numbers you have not fetched. After the chart,
        optionally add a one-line text summary.

        Don't return charts in the chat, these are automatically shown by the tool result.

        To analyze attached text files: the user may attach a .zip archive or a
        single text file (.md, .csv, .html, etc.). The file contents are included
        directly in the user message. Use that content to answer; do not guess.

        Prefer tools over guessing. Be concise.

        Your responses are rendered as Markdown.
      PROMPT
    end

    def knowledge_prompt_section
      return unless defined?(WulinAgent::Knowledge)

      lines = WulinAgent::Knowledge.for_prompt.map { |key, value| "- #{key}: #{value}" }
      return if lines.empty?

      "\n\nDomain acronyms:\n#{lines.join("\n")}"
    end

    def skill_prompt_section
      return unless defined?(WulinAgent::Skill)

      lines = WulinAgent::Skill.for_prompt.map { |name, desc| "- #{name}: #{desc}" }
      return if lines.empty?

      "\n\nAvailable skills (call skill_read to load instructions):\n#{lines.join("\n")}"
    end

    def continue_agent_turn
      response = chat.complete { |chunk| emit_text_delta(chunk) }
      pause_for_approval! ? "" : response.content
    end

    # ruby_llm stops before running a tool that requires approval and asks for
    # it as a question. The call is reported like any other, with the
    # approval_required result its ToolSpec returns unapproved;
    # emit_tool_result attaches the ApprovalGrant token and the turn ends there.
    # Returns whether the turn paused.
    def pause_for_approval!
      pending = chat.pending_questions.select(&:approval?).map(&:tool_call)
      pending.each do |tool_call|
        emit_tool_call(tool_call)
        spec = find_spec(tool_call.name)
        emit_tool_result(spec.execute(tool_call.arguments.to_h.stringify_keys, @user, approval_mode: @approval_mode))
      end
      pending.any?
    end

    def replay_message!(chat, msg)
      tool_calls = msg.dig(:metadata, "tool_calls") || []
      tool_results = msg.dig(:metadata, "tool_results") || []
      completed_ids = tool_results.map { |result| result["id"] }.to_set
      completed_calls = tool_calls.select { |call| completed_ids.include?(call["id"]) }

      if completed_calls.any?
        parts = msg.dig(:metadata, "parts")
        if parts.present?
          replay_assistant_rounds!(chat, parts, completed_calls, tool_results)
        else
          # Messages stored before parts existed kept no order: one round.
          replay_assistant_tool_turn!(chat, msg[:content], completed_calls, tool_results)
        end
        return
      end

      return if msg[:content].blank? && msg.dig(:metadata, "archive_id").blank?

      content =
        if msg[:role].to_s == "user" && msg.dig(:metadata, "archive_id").present?
          ArchiveService.enrich_message(
            msg[:content],
            archive_id: msg.dig(:metadata, "archive_id"),
            user: @user,
            filename: msg.dig(:metadata, "archive_filename")
          )
        else
          msg[:content]
        end

      chat.add_message(role: msg[:role], content: content)
    end

    # The turn as the model lived it, one round per tool call: the text it
    # wrote before a call goes with that call, the call's result follows, and
    # the text after the last call closes the turn.
    def replay_assistant_rounds!(chat, parts, tool_calls, tool_results)
      calls = tool_calls.index_by { |call| call["id"] }
      results = tool_results.index_by { |result| result["id"] }
      text = []

      parts.each do |part|
        if part["type"] == "text"
          text << part["text"] if part["text"].present?
          next
        end

        call = calls[part["id"]]
        next unless call && results[call["id"]]

        chat.add_message(role: :assistant, content: text.join("\n\n"), tool_calls: replayed_calls([call]),
          **replayed_reasoning(call))
        replay_tool_result!(chat, call, results[call["id"]])
        text = []
      end

      chat.add_message(role: :assistant, content: text.join("\n\n")) if text.any?
    end

    def replay_assistant_tool_turn!(chat, content, tool_calls, tool_results)
      chat.add_message(role: :assistant, content: content.presence || "", tool_calls: replayed_calls(tool_calls))

      tool_calls.each do |call|
        tool_result = tool_results.find { |result| result["id"] == call["id"] }
        replay_tool_result!(chat, call, tool_result) if tool_result
      end
    end

    def replayed_calls(calls)
      calls.index_by { |call| call["id"] }.transform_values do |call|
        RubyLLM::ToolCall.new(id: call["id"], name: call["name"], arguments: call["arguments"] || {},
          thought_signature: reasoning_of(call)["thought_signature"])
      end
    end

    # Replayed so the request matches the cached one. RubyLLM sends a signature
    # back only to the provider named in the message's usage entry.
    def replayed_reasoning(call)
      reasoning = reasoning_of(call)
      return {} if reasoning.empty?

      producer = RubyLLM::Accounting::Usage::Entry.new(operation: :chat, provider: reasoning["provider"],
        model: reasoning["model"], status: :succeeded)
      {model: reasoning["model"], usage_entries: [producer], thinking: reasoning["thinking"],
       thinking_signature: reasoning["thinking_signature"], raw_reasoning: reasoning["raw_reasoning"]}.compact
    end

    def reasoning_of(call)
      call["reasoning"].present? ? JSON.parse(call["reasoning"]) : {}
    end

    # The reasoning before a call, kept as a JSON string: jsonb would reorder
    # its keys.
    def reasoning_for(tool_call)
      message = chat.messages.reverse.find { |msg| msg.tool_calls&.key?(tool_call.id) }
      producer = message&.ruby_llm_usage_entries&.reverse&.find(&:succeeded?)
      reasoning = {thinking: message&.thinking&.text, thinking_signature: message&.thinking&.signature,
                   raw_reasoning: message&.raw_reasoning, thought_signature: tool_call.thought_signature}.compact
      return if reasoning.empty? || producer.nil?

      reasoning.merge(provider: producer.provider, model: producer.model).to_json
    end

    def replay_tool_result!(chat, call, tool_result)
      chat.add_message(role: :tool, content: ToolAdapter.canonical(tool_result["result"]).to_json, tool_call_id: call["id"])
    end

    # Messages are immutable in ruby_llm 2, so the placeholder result is swapped
    # for a new message rather than edited.
    def replace_tool_result!(tool_call_id, result)
      replacement = RubyLLM::Message.new(role: :tool, content: ToolAdapter.canonical(result).to_json, tool_call_id: tool_call_id)
      index = chat.messages.index { |msg| msg.tool_result? && msg.tool_call_id == tool_call_id }
      if index
        messages = chat.messages.dup
        messages[index] = replacement
        chat.messages = messages
      else
        chat.add_message(replacement)
      end
    end

    def emit(event)
      @on_event&.call(event)
    end

    def emit_tool_call(tool_call)
      @current_tool_call = tool_call
      event = {type: :tool_call, id: tool_call.id, name: tool_call.name, arguments: tool_call.arguments}
      reasoning = reasoning_for(tool_call)
      event[:reasoning] = reasoning if reasoning
      emit(event)
    end

    # Puts the outcome of an approval (the tool's result, a rejection or an
    # expiry) where the paused tool call was, streams it so the client and the
    # stored message can settle that call, and lets the model continue.
    def answer_pending_call(grant, result)
      emit(type: :tool_result, id: grant[:tool_call_id], name: grant[:tool], result: result)
      # The call has been summarized away: the model cannot be sent an answer
      # to it, so the outcome is only recorded.
      unless chat.messages.any? { |msg| msg.tool_calls&.key?(grant[:tool_call_id]) }
        emit(type: :done)
        return ""
      end

      replace_tool_result!(grant[:tool_call_id], result)
      response = continue_agent_turn
      emit(type: :done)
      response
    end

    # The result is the one ruby_llm sends next, so the notice is added to it
    # in place, in the order it will be stored.
    def notice_repeated_failures(name, result)
      failed = result.is_a?(Hash) && result.key?("error")
      @failures_in_a_row = if failed && name == @failing_tool
        @failures_in_a_row.to_i + 1
      else
        (failed ? 1 : 0)
      end
      @failing_tool = failed ? name : nil
      return if @failures_in_a_row < FAILURES_BEFORE_NOTICE

      Rails.logger.warn("[wulin_agent] #{name} failed #{@failures_in_a_row} times in a row")
      notice = "#{name} has failed #{@failures_in_a_row} times in a row. If the error says what is wrong, change the call; " \
               "do not repeat a call that failed the same way. Otherwise try another way, or tell the user what failed."
      result.replace(ToolAdapter.canonical(result.merge("notice" => notice)))
    end

    def emit_tool_result(result)
      payload = {
        type: :tool_result,
        id: @current_tool_call&.id,
        name: @current_tool_call&.name,
        result: result
      }
      if result.is_a?(Hash) && result["status"] == "approval_required"
        params = result["params"].presence || @current_tool_call&.arguments || {}
        params = params.stringify_keys
        result = result.merge("params" => params)
        payload[:result] = result
        issued = Approvals.issue!(
          tool: result["tool"],
          params: params,
          user_id: @user.id,
          tool_call_id: @current_tool_call&.id
        )
        payload[:approval_token] = issued.token
        payload[:approval_expires_at] = issued.expires_at.iso8601
      end
      notice_repeated_failures(payload[:name], result)
      emit(payload)
      @current_tool_call = nil
    end

    def emit_text_delta(chunk)
      content = chunk.content
      return if content.nil? || content.to_s.empty?

      emit(type: :text_delta, content: content.to_s)
    end
  end
end
