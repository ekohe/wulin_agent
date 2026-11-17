# frozen_string_literal: true

require "rails_helper"

RSpec.describe WulinAgent::AnalysisResult do
  def result(**options)
    described_class.build(title: "Example", rows: [{id: "a", label: "Same", value: 2}, {id: "b", label: "Same", value: 3}],
      dimension: {name: "category", label: "Category", type: "nominal"},
      measure: {name: "count", label: "Count", unit: "count", additive: true, partitioned: true},
      scope: {source: "example", coverage: "complete", description: "All authorized example rows"}, **options)
  end

  it "automatically presents rankings and preserves entity IDs despite identical labels" do
    value = result(task: "ranking", limit: 1)
    expect(value.dig("presentation", "type")).to eq("bar")
    expect(value.dig("dataset", "rows")).to eq([{"id" => "b", "label" => "Same", "value" => 3}])
    expect(value.dig("dataset", "total")).to eq(5)
    expect(value.dig("dataset", "selected_total")).to eq(3)
    expect(value.dig("dataset", "selection", "limited")).to be(true)
  end

  it "ranks lowest first on request and only for rankings" do
    value = result(task: "ranking", limit: 1, order: "lowest")
    expect(value.dig("dataset", "rows")).to eq([{"id" => "a", "label" => "Same", "value" => 2}])
    expect(value.dig("presentation", "order")).to eq("lowest")
    expect(value.dig("dataset", "selected_total")).to eq(2)
    expect(result(task: "ranking").fetch("presentation")).not_to have_key("order")
    expect(result(task: "composition", order: "lowest")).to eq("error" => "order lowest applies to ranking only")
    expect(result(task: "ranking", order: "smallest")).to eq("error" => "order must be highest or lowest")
  end

  it "honors table/text-only preferences with no chart decision" do
    %w[table text].each do |view|
      expect(result(presentation: view).dig("presentation", "type")).to eq(view)
    end
  end

  it "keeps a full denominator and an explicit remainder for a top-N donut" do
    value = result(task: "ranking", presentation: "donut", limit: 1)
    expect(value.dig("presentation", "type")).to eq("donut")
    composition = value.dig("presentation", "composition")
    expect(composition["denominator"]).to eq(5)
    expect(composition["parts"].map { |p| p["value"] }).to eq([3, 2])
    expect(composition["parts"].map { |p| p["share"] }).to eq([0.6, 0.4])
    expect(composition["parts"].last).to include("kind" => "remainder", "group_count" => 1)
    expect(value.dig("dataset", "selected_total")).to eq(3)
    expect(result(task: "composition").dig("presentation", "type")).to eq("donut")
    expect(result(presentation: "pie", limit: 1).dig("presentation", "reason")).to eq("pie_requires_complete_partition")
  end

  it "refuses shares for incomplete, overlapping, nonadditive, negative or zero data" do
    [
      {scope: {source: "sample", description: "Sample", coverage: "partial"}},
      {measure: {additive: true}}, {measure: {additive: true, partitioned: false}},
      {measure: {additive: false, partitioned: true}},
      {rows: [{id: "a", label: "A", value: -1}]},
      {rows: [{id: "a", label: "A", value: 0}]}
    ].each do |options|
      value = result(presentation: "donut", **options)
      expect(value.dig("presentation", "type")).to eq("table")
      expect(value.dig("presentation", "reason")).to eq("composition_requires_partition")
    end
  end

  it "avoids identity collisions, preserves zero remainders, and limits slice counts" do
    rows = [{id: "__remainder__", label: "Others", value: 1}, {id: "b", label: "Others", value: 0}]
    parts = result(rows: rows, presentation: "donut", limit: 1).dig("presentation", "composition", "parts")
    expect(parts.last).to include("id" => "__remainder___", "value" => 0, "share" => 0.0)
    rows = 8.times.map { |i| {id: i.to_s, label: i.to_s, value: i + 1} }
    expect(result(rows: rows, presentation: "donut", limit: 5).dig("presentation", "composition", "parts").size).to eq(6)
    expect(result(rows: rows, presentation: "donut", limit: 6).dig("presentation", "type")).to eq("bar")
    expect(result(rows: rows, task: "composition", limit: 5).dig("presentation", "reason")).to eq("composition_bar_preferred")
    expect(result(rows: rows.first(1), presentation: "donut").dig("presentation", "composition", "parts").first["share"]).to eq(1.0)
  end

  it "explains incompatible or unavailable chart choices" do
    expect(result(presentation: "line").dig("presentation", "reason")).to eq("line_requires_time")
    expect(result(presentation: "line").dig("presentation", "type")).to eq("bar")
    expect(result(rows: []).dig("presentation", "reason")).to eq("empty_data")
  end

  it "sorts temporal values without truncating the time axis" do
    rows = [{id: "2026-10-02", label: "Oct 2", value: 2}, {id: "2026-10-01", label: "Oct 1", value: 1}]
    value = result(rows: rows, dimension: {type: "temporal"}, task: "time_series", limit: 1,
      scope: {source: "example", coverage: "complete", description: "Observed dates",
              temporal: WulinAgent::TemporalScope.build(grain: "day", timezone: "date_only")})
    expect(value.dig("presentation", "type")).to eq("line")
    expect(value.dig("dataset", "rows").map { |row| row["id"] }).to eq(%w[2026-10-01 2026-10-02])
  end

  it "rejects malformed data, duplicate IDs and invalid requests" do
    [
      {rows: [nil]}, {rows: [{id: "a", label: "A", value: Float::NAN}]},
      {rows: [{id: "a", label: "A", value: 1}, {id: "a", label: "B", value: 2}]},
      {limit: 0}, {limit: "5"}, {task: "unknown"}, {presentation: "execute_code"},
      {dimension: nil}, {dimension: {type: "temporal"}}, {dimension: {type: "nominal", label: {bad: true}}}
    ].each { |options| expect(result(**options)).to have_key("error") }
  end
  it "selects top dates by value but connects their line in chronological order" do
    rows = [
      {id: "2026-01-01", label: "Jan", value: 5}, {id: "2026-02-01", label: "Feb", value: 10},
      {id: "2026-03-01", label: "Mar", value: 7}, {id: "2026-04-01", label: "Apr", value: 1}
    ]
    line = result(rows: rows, dimension: {type: "temporal"}, task: "ranking", presentation: "line", limit: 3,
      scope: {source: "example", coverage: "complete", description: "Dates", temporal: WulinAgent::TemporalScope.build(grain: "month", timezone: "date_only")})
    expect(line.dig("presentation", "type")).to eq("line")
    expect(line.dig("dataset", "rows").map { |row| row["id"] }).to eq(%w[2026-01-01 2026-02-01 2026-03-01])
    expect(line.dig("dataset", "selected_total")).to eq(22)
    expect(line.dig("dataset", "total")).to eq(23)
    bar = result(rows: rows, dimension: {type: "temporal"}, task: "ranking", limit: 3,
      scope: {source: "example", coverage: "complete", description: "Dates", temporal: WulinAgent::TemporalScope.build(grain: "month", timezone: "date_only")})
    expect(bar.dig("dataset", "rows").map { |row| row["id"] }).to eq(%w[2026-02-01 2026-03-01 2026-01-01])
  end

  it "serializes decimal measures, totals and shares as JSON numbers after exact aggregation" do
    value = result(rows: [{id: "a", label: "A", value: BigDecimal("0.1")},
      {id: "b", label: "B", value: BigDecimal("0.2")}], task: "composition", limit: 1)
    decoded = JSON.parse(value.to_json)
    expect(decoded.dig("dataset", "rows", 0, "value")).to eq(0.2)
    expect(decoded.dig("dataset", "total")).to eq(0.3)
    expect(decoded.dig("presentation", "composition", "denominator")).to eq(0.3)
    parts = decoded.dig("presentation", "composition", "parts")
    expect(parts.map { |part| part["value"] }).to eq([0.2, 0.1])
    expect(parts.first["share"]).to be_within(1e-12).of(2.0 / 3)
    expect(parts.all? { |part| part["share"].is_a?(Float) }).to be(true)
  end

  it "rejects values that cannot cross the chart JSON boundary safely" do
    [2**53, BigDecimal("1e400"), BigDecimal("0.10000000000000000001"), BigDecimal("90071992547409.91")].each do |number|
      expect(result(rows: [{id: "a", label: "A", value: number}])).to have_key("error")
    end
  end

  it "rejects non-JSON numeric classes before sorting or calculating a partition" do
    [Complex(1, 1), Rational(1, 3)].each do |number|
      expect(result(rows: [{id: "a", label: "A", value: number}], task: "composition")).to have_key("error")
    end
  end

  it "accepts a host-owned concise scope without accepting structured or unbounded summaries" do
    scope = {source: "example", coverage: "complete", description: "Full filtering methodology", summary: "Filtered count"}
    expect(result(scope: scope).dig("dataset", "scope", "summary")).to eq("Filtered count")
    expect(result(scope: scope.merge(summary: {}))).to have_key("error")
    expect(result(scope: scope.merge(summary: "x" * 241))).to have_key("error")
  end
end
