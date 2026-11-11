# frozen_string_literal: true

module WulinAgent
  class Conversation < ApplicationRecord
    self.table_name = "agent_conversations"

    APPROVAL_MODES = %w[auto confirm_writes confirm_all].freeze
    STATUSES = %w[idle running].freeze
    RUNNING_TIMEOUT = 10.minutes

    belongs_to :user, optional: true
    has_many :messages,
      class_name: "WulinAgent::Message",
      foreign_key: :conversation_id,
      dependent: :destroy,
      inverse_of: :conversation

    validates :approval_mode, inclusion: {in: APPROVAL_MODES}
    validates :status, inclusion: {in: STATUSES}

    def running?
      return false unless status == "running"

      if running_started_at && running_started_at < RUNNING_TIMEOUT.ago
        update!(status: "idle", running_started_at: nil)
        return false
      end

      true
    end

    def mark_running!
      update!(status: "running", running_started_at: Time.current)
    end

    def mark_idle!
      update!(status: "idle", running_started_at: nil)
    end

    def approval_mode_sym
      approval_mode.to_sym
    end

    # The summary goes as a user/assistant pair of its own.
    SUMMARY_INTRODUCTION = "Summary of this conversation so far, written when its earlier messages were set aside:"
    SUMMARY_ACKNOWLEDGEMENT = "Understood. I will continue from there."

    # The summary of what came before the context's start, then the messages from it.
    def history_for_runner(exclude_last: false)
      scope = context_messages
      scope = scope[0...-1] if exclude_last && scope.any?
      summary_turn + scope.map do |message|
        entry = {role: message.role.to_sym, content: message.content}
        entry[:metadata] = message.metadata if message.metadata.present?
        entry
      end
    end

    def context_messages
      scope = messages.chronological
      scope = scope.where(id: context_start_message_id..) if context_start_message_id
      scope.to_a
    end

    private

    def summary_turn
      text = [context_summary.presence, attachment_index].compact.join("\n\n")
      return [] if text.empty?

      [{role: :user, content: "#{SUMMARY_INTRODUCTION}\n\n#{text}"}, {role: :assistant, content: SUMMARY_ACKNOWLEDGEMENT}]
    end

    # Written here, not by the summarizer, so no attachment goes unlisted.
    def attachment_index
      return unless context_start_message_id

      attached = messages.chronological.where(role: "user", id: ...context_start_message_id)
        .select { |message| message.metadata["archive_id"].present? }
      return if attached.empty?

      lines = attached.map { |message| "- #{message.metadata["archive_filename"].presence || "attachment"} (message_id: #{message.id})" }
      "Files attached earlier (read_attachment reads them back):\n#{lines.join("\n")}"
    end
  end
end
