# frozen_string_literal: true

module WulinAgent
  class ConversationsController < ApplicationController
    include ActionController::Live

    before_action :require_current_user!
    before_action :disable_stream_caching, only: %i[create approve reject]
    # The panel counts down to approval deadlines in the server's time.
    before_action { response.headers["X-Server-Time"] = Time.current.iso8601(3) }

    def create
      stream_conversation_turn
    end

    def approve
      stream_conversation_turn
    end

    def reject
      stream_conversation_turn
    end

    def feedback
      conversation = user_conversations.find(params[:id])
      rating = params[:rating].to_s
      return head :unprocessable_entity unless %w[up down].include?(rating)

      message = rated_message(conversation)

      return head :not_found unless message

      message.update!(rating: rating)
      existing = WulinAgent::Skill.find_by(id: (message.metadata || {})["skill_id"])

      if rating == "up"
        skill = existing || WulinAgent::SkillDistiller.call(message: message, user: current_user)
        message.update!(metadata: message.metadata.merge("skill_id" => skill&.id))

        render json: {
          message_id: message.id,
          rating: message.rating,
          skill: skill&.as_json(only: %i[name description])
        }
      else # down
        existing&.destroy
        message.update!(metadata: message.metadata.except("skill_id"))
        render json: {message_id: message.id, rating: message.rating, skill: nil}
      end
    end

    def update
      conversation = user_conversations.find(params[:id])
      conversation.update!(approval_mode: params.require(:approval_mode))
      render json: {id: conversation.id, approval_mode: conversation.approval_mode}
    end

    def destroy
      conversation = user_conversations.find(params[:id])
      conversation.destroy!
      head :no_content
    end

    def show
      conversation = user_conversations.find(params[:id])
      render json: conversation_payload(conversation)
    end

    def index
      conversations = user_conversations
        .includes(:messages)
        .order(updated_at: :desc)
        .limit(50)

      render json: conversations.map { |conversation|
        {
          id: conversation.id,
          title: conversation_title(conversation),
          updated_at: conversation.updated_at.iso8601,
          approval_mode: conversation.approval_mode,
          **status_fields(conversation)
        }
      }
    end

    def agent_config
      render json: {model: WulinAgent.current_model, toolbar_enabled: WulinAgent.config.toolbar_enabled, openui_enabled: !!WulinAgent.config.openui_enabled}
    end

    def upload_archive
      result = ArchiveService.upload(file: params[:file], user: current_user)
      if result["error"]
        render json: result, status: :unprocessable_entity
      else
        render json: result
      end
    end

    private

    # Running, awaiting an answer to an approval (until when), or idle.
    def status_fields(conversation)
      return {status: "running", awaiting_approval_until: nil} if conversation.running?

      deadline = approval_deadline(conversation)
      {status: deadline ? "awaiting_approval" : "idle", awaiting_approval_until: deadline&.iso8601}
    end

    # A turn pauses on its last assistant message and waits until the first of
    # that pause's grants stops accepting an answer; nil when nothing waits.
    def approval_deadline(conversation)
      last = conversation.messages.select { |msg| msg.role == "assistant" }.max_by { |msg| [msg.created_at, msg.id] }
      return unless last

      last.metadata.fetch("tool_results", []).filter_map do |tool_result|
        token = tool_result_approval_token(tool_result)
        next unless token && tool_result["result"]["status"] == "approval_required"

        WulinAgent::Approvals.pending_expiry(token, user_id: current_user.id)
      end.min
    end

    def conversation_payload(conversation)
      {
        id: conversation.id,
        approval_mode: conversation.approval_mode,
        # The model reads earlier messages only as a summary.
        context_start_message_id: conversation.context_start_message_id,
        **status_fields(conversation),
        messages: conversation.messages.chronological.map do |message|
          {id: message.id, role: message.role, content: message.content, metadata: client_metadata(message), rating: message.rating}
        end
      }
    end

    # A call's reasoning is for the model only. An attachment says whether it
    # can still be read.
    def client_metadata(message)
      metadata = message.metadata
      if metadata["archive_id"].present?
        metadata = metadata.merge("archive_unavailable" => !WulinAgent::ArchiveService.available?(archive_id: metadata["archive_id"], user: current_user))
      end
      return metadata unless metadata["tool_calls"].present?

      metadata.merge("tool_calls" => metadata["tool_calls"].map { |call| call.except("reasoning") })
    end

    def conversation_title(conversation)
      conversation.title.presence ||
        conversation.messages.chronological.first&.content&.truncate(80) ||
        "Conversation ##{conversation.id}"
    end

    def stream_conversation_turn
      @stream_client_connected = true
      conversation = find_or_create_conversation
      runner_history = nil
      if action_name == "create"
        return head :unprocessable_entity unless create_turn_valid?
        # A turn waiting on an approval is not over; the client answers it first.
        return head :conflict if approval_deadline(conversation)

        conversation.messages.create!(
          role: "user",
          content: message_param,
          metadata: user_message_metadata
        )
        WulinAgent::ContextCompactor.new(conversation).call
        runner_history = conversation.history_for_runner(exclude_last: true)
      end

      conversation.mark_running!

      setup_stream_headers!(conversation)
      @assistant_message = conversation.messages.new(
        role: "assistant",
        content: "",
        metadata: {}
      )
      @assistant_message.save!(validate: false)
      last_persist_at = Time.current
      writer = WulinAgent::DataStreamWriter.new(
        response.stream,
        on_persist: lambda do |stream_writer|
          next if Time.current - last_persist_at < 0.3

          last_persist_at = Time.current
          @assistant_message.update_columns(
            content: stream_writer.assistant_text,
            metadata: stream_writer.metadata,
            updated_at: Time.current
          )
        end
      )
      runner = build_runner(conversation, history: runner_history)

      assistant_content = run_runner_turn(runner) { |event| stream_write { writer.write(event) } }

      resolve_pending_approval!(conversation, writer) if %w[approve reject].include?(action_name)

      @assistant_message.update!(
        content: writer.assistant_text.presence || assistant_content.to_s,
        # What the turn's last request cost, for ContextCompactor.
        metadata: writer.metadata.merge({"input_tokens" => runner.input_tokens}.compact)
      )
      stream_write { writer.write_message_saved(@assistant_message.id) }
    rescue => e
      Rails.logger.error(
        "[wulin_agent] #{e.class}: #{e.message}\n#{e.backtrace&.first(10)&.join("\n")}"
      )
      error_text = assistant_error_text(e)
      # A tool the user approved may have run before the failure; keep its result.
      settle_pending_approval_after_failure(conversation, writer)
      if writer
        stream_write do
          writer.write(type: :error_text, content: error_text)
          writer.close
        end
      end
      if @assistant_message
        @assistant_message.update!(
          content: writer&.assistant_text.presence || error_text,
          metadata: writer&.metadata || {}
        )
      else
        conversation.messages.create!(
          role: "assistant",
          content: writer&.assistant_text.presence || error_text,
          metadata: writer&.metadata || {}
        )
      end
    ensure
      conversation&.mark_idle!
      response.stream.close
    end

    def run_runner_turn(runner, &on_event)
      case action_name
      when "create"
        runner.run(message_param, archive_id: params[:archive_id], &on_event)
      when "approve"
        runner.run_approved(token: params[:token], params: params[:params], &on_event)
      when "reject"
        runner.run_rejected(token: params[:token], reason: params[:reason], &on_event)
      end
    end

    def require_current_user!
      head :unauthorized unless current_user
    end

    def find_or_create_conversation
      if params[:conversation_id].present? || params[:id].present?
        user_conversations.find(params[:conversation_id].presence || params[:id])
      else
        user_conversations.create!(approval_mode: approval_mode_for_create)
      end
    end

    def approval_mode_for_create
      mode = params[:approval_mode].to_s
      WulinAgent::Conversation::APPROVAL_MODES.include?(mode) ? mode : "confirm_writes"
    end

    def user_conversations
      WulinAgent::Conversation.where(user_id: current_user.id)
    end

    def assistant_error_text(error)
      message = error.message
      message = "Agent tool configuration error: #{message}" if error.is_a?(WulinAgent::ToolSchemaError)

      "Error : #{message}"
    end

    def message_param
      params[:message].to_s
    end

    def create_turn_valid?
      message_param.strip.present? || params[:archive_id].present?
    end

    def user_message_metadata
      archive_id = params[:archive_id].to_s.strip
      return {} if archive_id.empty?

      {"archive_id" => archive_id}.merge(
        ArchiveService.attachment_metadata(archive_id: archive_id, user: current_user)
      )
    end

    def disable_stream_caching
      request.env["rack.etag"] = false
    end

    def setup_stream_headers!(conversation)
      response.headers["Content-Type"] = "text/plain; charset=utf-8"
      response.headers["Cache-Control"] = "no-cache"
      response.headers["X-Accel-Buffering"] = "no"
      response.headers["Last-Modified"] = Time.now.httpdate
      response.headers["X-Conversation-Id"] = conversation.id.to_s
    end

    def stream_write
      return unless @stream_client_connected

      yield
      response.stream.flush if response.stream.respond_to?(:flush)
    rescue ActionController::Live::ClientDisconnected
      Rails.logger.info "[wulin_agent] Client disconnected during stream"
      @stream_client_connected = false
    end

    def build_runner(conversation, history: nil)
      WulinAgent::Runner.new(
        user: current_user,
        approval_mode: conversation.approval_mode_sym,
        history: history || conversation.history_for_runner,
        conversation: conversation,
        cache_key: "wulin_agent:conversation:#{conversation.id}"
      )
    end

    # The runner streams how the paused call ended (its result, a rejection or
    # an expiry) under the call's id; store that on the message that paused.
    def resolve_pending_approval!(conversation, writer)
      token = params[:token]
      return if token.blank?

      message = conversation.messages.chronological.reverse.find do |msg|
        msg.metadata.fetch("tool_results", []).any? { |tr| tool_result_approval_token(tr) == token }
      end
      return unless message

      call_id = message.metadata["tool_results"].find { |tr| tool_result_approval_token(tr) == token }["id"]
      result = writer.metadata["tool_results"].find { |tr| tr["id"] == call_id }&.dig("result")
      return unless result

      tool_results = message.metadata["tool_results"].map do |tr|
        (tool_result_approval_token(tr) == token) ? tr.merge("result" => result) : tr
      end

      metadata = message.metadata.merge("tool_results" => tool_results)
      if action_name == "approve" && params[:params].is_a?(ActionController::Parameters)
        submitted = params[:params].to_unsafe_h.deep_stringify_keys
        metadata["tool_calls"] = metadata.fetch("tool_calls", []).map do |call|
          (call["id"] == call_id) ? call.merge("arguments" => submitted) : call
        end
      end
      message.update!(metadata: metadata)
    end

    def settle_pending_approval_after_failure(conversation, writer)
      return unless writer && %w[approve reject].include?(action_name)

      resolve_pending_approval!(conversation, writer)
    rescue => e
      # The turn's own error still has to reach the user; this one only logs.
      Rails.logger.error("[wulin_agent] could not store the approval outcome: #{e.class}: #{e.message}")
    end

    def tool_result_approval_token(tool_result)
      result = tool_result["result"]
      result["approval_token"] if result.is_a?(Hash)
    end

    def rated_message(conversation)
      return nil if params[:message_id].blank?

      conversation.messages.find_by(id: params[:message_id])
    end
  end
end
