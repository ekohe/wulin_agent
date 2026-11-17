# frozen_string_literal: true

require "rails_helper"

RSpec.describe WulinAgent::ConfirmedEdits do
  let(:spec) { WulinAgent::ToolSpec.new(name: "update_record") }
  let(:before) { {"controller" => "example", "attributes" => {"role" => "Developer"}} }
  let(:after) { {"controller" => "example", "attributes" => {"role" => "Designer"}} }
  let(:success) { {"success" => true, "receipt" => {"id" => 11}} }

  it "protects edited fields on the confirmed record while permitting unrelated work" do
    guard = described_class.new
    result = guard.record("create_record", before, after, success)
    expect(result.dig("approval_decision", "confirmed_arguments")).to eq(after)
    conflict = {"controller" => "example", "id" => 11, "attributes" => {"role" => "Developer"}}
    expect(guard.check(spec, conflict)).to include("code" => "confirmed_edit_conflict")
    expect(guard.check(spec, conflict.merge("id" => 12))).to be_nil
    expect(guard.check(spec, conflict.merge("attributes" => {"name" => "Other"}))).to be_nil
    expect(guard.check(spec, conflict.merge("attributes" => {"role" => "Designer"}))).to be_nil
  end

  it "restores decisions across approval continuations but resets on a new user message" do
    result = described_class.new.record("create_record", before, after, success)
    history = [{role: :user, content: "Create"}, {role: :assistant, metadata: {"tool_results" => [{"name" => "create_record", "result" => result}]}}]
    params = {"controller" => "example", "id" => "11", "attributes" => {"role" => "Developer"}}
    expect(described_class.new(history).check(spec, params)).not_to be_nil
    expect(described_class.new(history + [{role: :user, content: "Change the role"}]).check(spec, params)).to be_nil
  end

  it "does not protect failed writes or unchanged proposals" do
    guard = described_class.new
    expect(guard.record("create_record", before, after, {"error" => "Failed"})).to eq("error" => "Failed")
    expect(guard.record("create_record", before, before, success)).to eq(success)
    expect(guard.check(spec, {"controller" => "example", "id" => 11, "attributes" => {"role" => "Developer"}})).to be_nil
  end
end

RSpec.describe "Latest confirmed field decision" do
  it "uses the most recent human confirmation for each field" do
    guard = WulinAgent::ConfirmedEdits.new
    original = {"controller" => "example", "id" => 11, "attributes" => {"role" => "A"}}
    second = original.merge("attributes" => {"role" => "B"})
    final = original.merge("attributes" => {"role" => "C"})
    guard.record("update_record", original, second, {"success" => true})
    guard.record("update_record", second, final, {"success" => true})
    expect(guard.check(WulinAgent::ToolSpec.new(name: "update_record"), final)).to be_nil
    expect(guard.check(WulinAgent::ToolSpec.new(name: "update_record"), second)).not_to be_nil
  end
end
