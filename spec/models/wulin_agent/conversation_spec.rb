# frozen_string_literal: true

require "rails_helper"

RSpec.describe WulinAgent::Conversation do
  let(:user) { User.create!(email: "conv-#{SecureRandom.hex(4)}@example.com") }

  describe "validations" do
    it "requires a valid approval_mode" do
      conversation = described_class.new(user: user, approval_mode: "invalid")

      expect(conversation).not_to be_valid
      expect(conversation.errors[:approval_mode]).to be_present
    end

    it "accepts all approval modes" do
      described_class::APPROVAL_MODES.each do |mode|
        conversation = described_class.new(user: user, approval_mode: mode)
        expect(conversation).to be_valid
      end
    end
  end

  describe "defaults" do
    it "defaults approval_mode to confirm_writes" do
      conversation = described_class.create!(user: user)

      expect(conversation.approval_mode).to eq("confirm_writes")
    end

    it "defaults status to idle" do
      conversation = described_class.create!(user: user)

      expect(conversation.status).to eq("idle")
      expect(conversation).not_to be_running
    end
  end

  describe "running status" do
    it "marks running and idle" do
      conversation = described_class.create!(user: user)

      conversation.mark_running!
      expect(conversation).to be_running

      conversation.mark_idle!
      expect(conversation.status).to eq("idle")
      expect(conversation).not_to be_running
    end

    it "auto-clears stale running status" do
      conversation = described_class.create!(
        user: user,
        status: "running",
        running_started_at: 15.minutes.ago
      )

      expect(conversation.running?).to be false
      expect(conversation.status).to eq("idle")
    end
  end

  describe "associations" do
    it "destroys messages when destroyed" do
      conversation = described_class.create!(user: user)
      conversation.messages.create!(role: "user", content: "hi")

      expect { conversation.destroy }.to change(WulinAgent::Message, :count).by(-1)
    end
  end

  describe "#approval_mode_sym" do
    it "returns the approval mode as a symbol" do
      conversation = described_class.create!(user: user, approval_mode: "auto")

      expect(conversation.approval_mode_sym).to eq(:auto)
    end
  end

  describe "#history_for_runner" do
    it "returns chronological messages for the runner" do
      conversation = described_class.create!(user: user)
      conversation.messages.create!(role: "user", content: "first")
      conversation.messages.create!(role: "assistant", content: "second")

      expect(conversation.history_for_runner).to eq(
        [
          {role: :user, content: "first"},
          {role: :assistant, content: "second"}
        ]
      )
    end

    it "can exclude the last message" do
      conversation = described_class.create!(user: user)
      conversation.messages.create!(role: "user", content: "first")
      conversation.messages.create!(role: "assistant", content: "second")

      expect(conversation.history_for_runner(exclude_last: true)).to eq(
        [{role: :user, content: "first"}]
      )
    end

    it "includes message metadata for tool replay" do
      conversation = described_class.create!(user: user)
      metadata = {
        "tool_calls" => [{"id" => "call_1", "name" => "list_records", "arguments" => {}}],
        "tool_results" => [{"id" => "call_1", "name" => "list_records", "result" => {"rows" => []}}]
      }
      conversation.messages.create!(role: "assistant", content: "", metadata: metadata)

      expect(conversation.history_for_runner.last).to eq(
        {role: :assistant, content: "", metadata: metadata}
      )
    end

    it "starts at the stored context start" do
      conversation = described_class.create!(user: user)
      rows = %w[a b c d].each_with_index.map { |text, i| conversation.messages.create!(role: i.even? ? "user" : "assistant", content: text) }
      conversation.update!(context_start_message_id: rows[2].id)

      expect(conversation.history_for_runner.map { |entry| entry[:content] }).to eq(%w[c d])
    end
  end

  describe "a summarized conversation" do
    it "sends the summary as a turn of its own, then the messages from the context's start" do
      conversation = described_class.create!(user: user)
      rows = %w[a b c d].each_with_index.map { |text, i| conversation.messages.create!(role: i.even? ? "user" : "assistant", content: text) }
      conversation.update!(context_start_message_id: rows[2].id, context_summary: "what happened")

      expect(conversation.history_for_runner).to eq([
        {role: :user, content: "#{described_class::SUMMARY_INTRODUCTION}\n\nwhat happened"},
        {role: :assistant, content: described_class::SUMMARY_ACKNOWLEDGEMENT},
        {role: :user, content: "c"},
        {role: :assistant, content: "d"}
      ])
      expect(conversation.history_for_runner(exclude_last: true).last).to eq({role: :user, content: "c"})
    end

    it "lists the attachments before the context's start, even without a summary" do
      conversation = described_class.create!(user: user)
      file = conversation.messages.create!(role: "user", content: "a", metadata: {"archive_id" => "x", "archive_filename" => "rates.csv"})
      conversation.messages.create!(role: "assistant", content: "b")
      start = conversation.messages.create!(role: "user", content: "c")
      conversation.update!(context_start_message_id: start.id)

      expect(conversation.history_for_runner.first[:content]).to eq(
        "#{described_class::SUMMARY_INTRODUCTION}\n\nFiles attached earlier (read_attachment reads them back):\n" \
        "- rates.csv (message_id: #{file.id})"
      )
    end
  end
end
