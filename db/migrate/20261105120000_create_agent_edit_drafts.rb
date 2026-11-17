# frozen_string_literal: true

class CreateAgentEditDrafts < ActiveRecord::Migration[6.1]
  def change
    create_table :agent_edit_drafts do |t|
      t.string :public_id, null: false
      t.bigint :user_id, null: false
      t.string :adapter, null: false
      t.string :title, null: false
      t.string :status, null: false, default: "draft"
      t.integer :revision, null: false, default: 0
      t.integer :validated_revision
      %i[target snapshot form base_values values field_errors result].each do |field|
        t.jsonb field, null: false, default: {}
      end
      t.jsonb :preview_changes, null: false, default: []
      t.datetime :expires_at, null: false
      t.timestamps
    end
    add_index :agent_edit_drafts, :public_id, unique: true
    add_index :agent_edit_drafts, [:user_id, :created_at]
    add_index :agent_edit_drafts, :expires_at
  end
end
