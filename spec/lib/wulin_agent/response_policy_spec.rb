# frozen_string_literal: true

require "spec_helper"
require "active_support/all"
require_relative "../../../lib/wulin_agent/approvals"
require_relative "../../../lib/wulin_agent/tool_spec"
require_relative "../../../lib/wulin_agent/response_policy"
require_relative "../../../lib/wulin_agent/temporal_scope"

RSpec.describe WulinAgent::ResponsePolicy do
  let(:calls) { [] }
  let(:tool) do
    WulinAgent::ToolSpec.new(name: "report", operation: "analyze", mutating: false, scope_parameters: %w[from to],
      params_schema: {properties: {from: {type: "string"}, to: {type: "string"}}},
      callable: ->(params, _) {
        calls << params
        {"display" => "analysis", "dataset" => {"rows" => []}}
      })
  end
  it "carries explicit roles without passing presentation metadata to the host query" do
    result = described_class.new.tools([tool]).first.execute({"from" => "2027-01", "result_role" => "context"})
    expect(result.dig("response", "role")).to eq("context")
    expect(calls.first).not_to have_key("result_role")
    expect(tool.params_schema[:properties]).not_to have_key(:result_role)
  end

  it "stamps the executing server tool rather than accepting caller provenance" do
    tool.callable = ->(*) { {"display" => "analysis", "dataset" => {"rows" => []}, "provenance" => {"tool" => "invented"}} }
    result = described_class.new.tools([tool]).first.execute({"provenance" => {"tool" => "client"}})
    expect(result["provenance"]).to eq("version" => 1, "kind" => "server_tool", "tool" => "report")
  end

  it "refuses a temporal provider result without declared time semantics" do
    tool.callable = ->(*) { {"display" => "analysis", "presentation" => {"task" => "time_series"}, "dataset" => {"rows" => []}} }
    result = described_class.new.tools([tool]).first.execute({})
    expect(result).to include("code" => "invalid_analysis_contract")
    expect(result).not_to have_key("provenance")
  end
  it "rejects an implicit broadening after an empty scoped result before querying" do
    policy = described_class.new
    wrapped = policy.tools([tool]).first
    wrapped.execute({"from" => "2027-01", "to" => "2027-02"})
    expect(wrapped.execute({})).to include("code" => "query_scope_required")
    expect(calls.size).to eq(1)
    wrapped.execute({"from" => "2027-03", "to" => "2027-04"})
    expect(calls.size).to eq(2)
    policy.reset
    wrapped.execute({})
    expect(calls.size).to eq(3)
  end
  it "restores empty-scope constraints across approval continuations" do
    history = [{role: :user, content: "Report"}, {role: :assistant, metadata: {
      "tool_calls" => [{"id" => "r", "arguments" => {"from" => "2027-01"}}],
      "tool_results" => [{"id" => "r", "name" => "report", "result" => {"display" => "analysis", "dataset" => {"rows" => []}}}]
    }}]
    wrapped = described_class.new(history).tools([tool]).first
    expect(wrapped.execute({})).to include("code" => "query_scope_required")
    expect(calls).to be_empty
  end
end

RSpec.describe "Scope parameter scalar values" do
  it "preserves false and zero instead of treating them as absent filters" do
    spec = WulinAgent::ToolSpec.new(name: "scope_report", operation: "analyze", mutating: false,
      scope_parameters: %w[active offset], params_schema: {},
      callable: ->(_, _) { {"display" => "analysis", "dataset" => {"rows" => []}} })
    tool = WulinAgent::ResponsePolicy.new.tools([spec]).first
    params = {"active" => false, "offset" => 0}
    expect(tool.execute(params)["error"]).to be_nil
    expect(tool.execute(params)["error"]).to be_nil
    expect(tool.execute({})).to include("code" => "query_scope_required")
  end
end
