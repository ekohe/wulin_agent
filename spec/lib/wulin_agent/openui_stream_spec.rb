# frozen_string_literal: true

require "rails_helper"

RSpec.describe WulinAgent::OpenUIStream do
  def chunk(arguments, id: nil, name: nil)
    RubyLLM::Chunk.new(role: :assistant, content: nil, tool_calls: {0 => RubyLLM::ToolCall.new(id: id, name: name, arguments: arguments)})
  end

  it "decodes UI argument deltas across fragments without requiring finished tool JSON" do
    stream = described_class.new
    previews = stream.feed(chunk('{"ui":"root = Stack([', id: "ui-1", name: "present_openui"))
    expect(previews.first).to eq(id: "ui-1", ui: "root = Stack([")
    expect(stream.feed(chunk('Text(\"Hello\")])"'))).to eq([{id: "ui-1", ui: 'root = Stack([Text("Hello")])'}])
    expect(stream.feed(chunk(',"references":[]}'))).to eq([])
  end

  it "ignores other tools and waits for unfinished unicode escapes" do
    stream = described_class.new
    expect(stream.feed(chunk('{"ui":"hidden', id: "other", name: "other_tool"))).to eq([])
    stream = described_class.new
    expect(stream.feed(chunk('{"ui":"Text(\"\u004', id: "ui-2", name: "present_openui"))).to eq([])
    expect(stream.feed(chunk('1\")"}')).first[:ui]).to eq('Text("A")')
  end

  it "never stores streaming previews as completed results" do
    writer = WulinAgent::DataStreamWriter.new(StringIO.new)
    writer.write(type: :openui_preview, id: "ui", ui: "root = Stack([", sources: {})
    expect(writer.metadata["tool_calls"]).to eq([])
    expect(writer.metadata["tool_results"]).to eq([])
  end
end
