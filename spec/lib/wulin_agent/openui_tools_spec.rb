# frozen_string_literal: true

require "rails_helper"

RSpec.describe WulinAgent::OpenUITools do
  let(:analysis) do
    WulinAgent::AnalysisResult.build(title: "Example", rows: [{id: "a", label: "A", value: 2}],
      dimension: {type: "nominal"}, measure: {additive: true},
      scope: {source: "example", coverage: "complete", description: "Authorized example rows"})
  end
  let(:sources) { {"result-a" => analysis} }

  it "uses the actual OpenUI parser to validate compositions referencing real host data" do
    result = described_class.present({"ui" => 'root = Stack([Card("Overview", [Metric("result-a", "total"), DataTable("result-a")])])', "references" => ["result-a"]}, sources)
    expect(result).to include("display" => "openui", "library" => "wulin-ui", "runtime_version" => "1.1.0")
    expect(result["sources"]).to eq(sources)
  end

  it "rejects unknown sources, unused sources and unauthorized query/mutation wiring" do
    expect(described_class.present({"ui" => 'root = Stack([Analysis("other")])', "references" => ["other"]}, sources)["error"]).to include("Unknown result")
    ['root = Stack([Text("Only text")])', 'root = Stack([InventedChart("result-a")])',
      "root = Stack([Analysis(\"result-a\")])\nwrite = Mutation(\"destroy_record\", {})"].each do |ui|
      expect(described_class.present({"ui" => ui, "references" => ["result-a"]}, sources)["error"]).to include("Invalid OpenUI")
    end
  end

  it "does not mutate or trust caller-authored replacements for source data" do
    before = sources.deep_dup
    result = described_class.present({"ui" => 'root = Stack([DataTable("result-a")])', "references" => ["result-a"], "sources" => {"result-a" => {"total" => 999}}}, sources)
    expect(result.dig("sources", "result-a", "dataset", "total")).to eq(2)
    expect(sources).to eq(before)
  end

  it "retains an explicitly requested chart instead of accepting only a KPI" do
    analysis["presentation"]["requested"] = "bar"
    result = described_class.present({"ui" => 'root = Stack([Metric("result-a", "total")])', "references" => ["result-a"]}, sources)
    expect(result["error"]).to include("explicit chart request")
  end

  it "fails safely when a deployment lacks Node or the validator" do
    allow(Open3).to receive(:popen3).and_raise(Errno::ENOENT)
    expect(described_class.present({"ui" => 'root = Stack([Analysis("result-a")])', "references" => ["result-a"]}, sources)["error"]).to include("validation is unavailable")
  end

  it "does not accept unbound model-authored operation claims" do
    expect(described_class.present({"ui" => 'root = Stack([Text("Created a record")])', "references" => []}, {})["error"]).to include("result references")
  end

  it "bounds correction attempts and stops presentation after success" do
    state = {}
    tool = described_class.build(sources: sources, state: state).first
    invalid = {"ui" => 'root = Stack([Analysis("missing")])', "references" => ["result-a"]}
    2.times { expect(tool.execute(invalid)).to have_key("error") }
    expect(tool.execute(invalid)["status"]).to eq("presentation_finished")

    tool = described_class.build(sources: sources).first
    valid = {"ui" => 'root = Stack([Analysis("result-a")])', "references" => ["result-a"]}
    expect(tool.execute(valid)["display"]).to eq("openui")
    expect(tool.execute(valid)["status"]).to eq("presentation_finished")
  end

  it "accepts decimal report values after the actual Rails JSON and Node validator boundary" do
    report = WulinAgent::AnalysisResult.build(title: "Revenue", rows: [
      {id: "a", label: "A", value: BigDecimal("95000.0")},
      {id: "b", label: "B", value: BigDecimal("30000.0")},
      {id: "c", label: "C", value: BigDecimal("24000.0")},
      {id: "d", label: "D", value: BigDecimal("45000.0")}
    ], dimension: {type: "nominal"}, measure: {precision: 2, additive: true, partitioned: true},
      scope: {source: "report", coverage: "complete", description: "Matching revenue"}, task: "composition", limit: 3)
    decoded = JSON.parse(report.to_json)
    expect(described_class.present({"ui" => 'root = Stack([Analysis("revenue")])', "references" => ["revenue"]}, {"revenue" => decoded})).to include("display" => "openui")
  end

  it "composes restored decimal-string snapshots without mutating history" do
    legacy = WulinAgent::AnalysisResult.build(title: "Legacy revenue", rows: [
      {id: "a", label: "A", value: BigDecimal("0.1")},
      {id: "b", label: "B", value: BigDecimal("0.2")}
    ], dimension: {type: "nominal"}, measure: {precision: 2, additive: true, partitioned: true},
      scope: {source: "legacy", coverage: "complete", description: "Saved revenue"}, task: "composition", limit: 1)
    legacy["dataset"]["rows"].each { |row| row["value"] = row["value"].to_s }
    %w[total selected_total].each { |key| legacy["dataset"][key] = legacy["dataset"][key].to_s }
    composition = legacy["presentation"]["composition"]
    composition["denominator"] = composition["denominator"].to_s
    composition["parts"].each { |part| %w[value share].each { |key| part[key] = part[key].to_s } }
    original = legacy.deep_dup
    state = WulinAgent::Presentation.new
    state.restore([{role: :assistant, metadata: {"tool_results" => [{"id" => "old", "result" => legacy}]}}])
    params = {"ui" => 'root = Stack([Analysis("old")])', "references" => ["old"]}
    expect(described_class.present(params, state.sources)).to include("display" => "openui")
    expect(legacy).to eq(original)
    invalid = original.deep_dup
    invalid["dataset"]["rows"][0]["value"] = "9007199254740993"
    expect(described_class.present(params, {"old" => invalid})).to have_key("error")
  end
end
