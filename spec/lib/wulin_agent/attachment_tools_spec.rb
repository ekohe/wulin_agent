# frozen_string_literal: true

require "rails_helper"

RSpec.describe WulinAgent::AttachmentTools do
  let(:user) { User.create!(email: "attach-#{SecureRandom.hex(4)}@example.com") }
  let(:conversation) { WulinAgent::Conversation.create!(user: user) }
  let(:tool) { described_class.build(conversation).first }
  let!(:message) { conversation.messages.create!(role: "user", content: "see", metadata: {"archive_id" => "a1", "archive_filename" => "big.md"}) }

  def read(params) = tool.execute(params.stringify_keys, user, approval_mode: :auto)

  it "reads an attachment of the conversation part by part" do
    allow(WulinAgent::ArchiveService).to receive(:available?).and_return(true)
    stub_const("WulinAgent::AttachmentTools::PART_CHARS", 10)
    allow(WulinAgent::ArchiveService).to receive(:build_context).with(archive_id: "a1", user: user).and_return("text" => "abcdefghijklmnopqrstuvwxyz")

    first = read(message_id: message.id)
    rest = read(message_id: message.id, offset: first["next_offset"])

    expect(first).to include("file" => "big.md", "total_chars" => 26, "offset" => 0, "next_offset" => 10, "text" => "abcdefghij")
    expect(rest).to include("offset" => 10, "next_offset" => 20, "text" => "klmnopqrst")
  end

  it "does not read another conversation's attachment, and lists what it can read" do
    other = WulinAgent::Conversation.create!(user: user)
    foreign = other.messages.create!(role: "user", content: "x", metadata: {"archive_id" => "a2"})
    allow(WulinAgent::ArchiveService).to receive(:available?).and_return(true)
    allow(WulinAgent::ArchiveService).to receive(:build_context)

    expect(read(message_id: foreign.id)).to eq("error" => "No readable file on message #{foreign.id}. Readable: big.md (message_id: #{message.id}).")
    expect(WulinAgent::ArchiveService).not_to have_received(:build_context)
  end

  it "tells the model to stop when no attachment can be read" do
    allow(WulinAgent::ArchiveService).to receive(:available?).and_return(false)

    expect(read(message_id: message.id)["error"]).to include("Do not call read_attachment again")
  end
end
