# frozen_string_literal: true

class AddContextToAgentConversations < ActiveRecord::Migration[6.1]
  def change
    add_column :agent_conversations, :context_start_message_id, :bigint
    add_column :agent_conversations, :context_summary, :text
  end
end
