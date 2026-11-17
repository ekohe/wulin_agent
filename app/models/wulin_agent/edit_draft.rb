# frozen_string_literal: true

module WulinAgent
  class EditDraft < ApplicationRecord
    self.table_name = "agent_edit_drafts"
    self.filter_attributes += %i[values base_values snapshot target]

    validates :public_id, :user_id, :adapter, :title, :expires_at, presence: true
    validates :status, inclusion: {in: %w[draft validated committed cancelled expired]}

    def self.for_user(user_id)
      where(user_id: user_id)
    end
  end
end
