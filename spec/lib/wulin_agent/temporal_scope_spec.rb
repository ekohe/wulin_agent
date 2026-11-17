# frozen_string_literal: true

require "rails_helper"

RSpec.describe WulinAgent::TemporalScope do
  it "uses the proleptic Gregorian calendar shared with the browser" do
    expect { described_class.date("1500-02-29") }.to raise_error(ArgumentError)
    expect(described_class.bucket("1500-03-01", grain: "month", timezone: "date_only")).to eq("1500-03-01")
    scope = described_class.build(grain: "month", timezone: "date_only", from: described_class.date("1500-03-01"), to: described_class.date("1500-03-31"))
    expect(described_class.warnings(scope).join).not_to include("Boundary months")
    expect { described_class.bucket(DateTime.iso8601("2026-01-01T23:00:00-08:00"), grain: "day", timezone: "date_only") }.to raise_error(ArgumentError, /timestamp/)
  end

  it "normalizes Rails timezone aliases and rejects malformed temporal rows" do
    scope = described_class.build(grain: "day", timezone: "Eastern Time (US & Canada)")
    expect(scope["timezone"]).to eq("America/New_York")
    expect { described_class.validate!(scope.merge("timezone" => "Eastern Time (US & Canada)")) }.to raise_error(ArgumentError, /IANA/)
    [nil, [nil], [{"id" => nil}]].each do |rows|
      expect { described_class.validate!(scope, rows: rows) }.to raise_error(ArgumentError)
    end
    expect { described_class.apply({"dataset" => nil}) }.to raise_error(ArgumentError, /dataset/)
    expect { described_class.bucket(Date.new(2026, 1, 1), grain: "day", timezone: "UTC") }.to raise_error(ArgumentError, /infer/)
  end
  it "buckets date-only values without shifting the calendar date" do
    expect(described_class.bucket("2024-02-29", grain: "month", timezone: "date_only")).to eq("2024-02-01")
    expect { described_class.bucket("2026-02-29", grain: "day", timezone: "date_only") }.to raise_error(ArgumentError)
  end

  it "converts timestamp offsets to the provider timezone before grouping" do
    expect(described_class.bucket("2026-03-01T00:30:00+08:00", grain: "month", timezone: "Etc/UTC")).to eq("2026-02-01")
    expect(described_class.bucket("2026-03-08T07:30:00Z", grain: "day", timezone: "America/New_York")).to eq("2026-03-08")
    expect { described_class.bucket("2026-03-01T00:30:00", grain: "day", timezone: "Etc/UTC") }.to raise_error(ArgumentError, /offset/)
  end

  it "rejects reversed periods, unsupported gap semantics and unaligned buckets" do
    scope = described_class.build(grain: "month", timezone: "date_only", from: Date.new(2026, 10, 15), to: Date.new(2026, 10, 31))
    expect(described_class.validate!(scope, rows: [{"id" => "2026-10-01"}])).to eq(scope)
    expect { described_class.validate!(scope, rows: [{"id" => "2026-09-01"}]) }.to raise_error(ArgumentError, /outside/)
    expect { described_class.validate!(scope, rows: [{"id" => "2026-10-15"}]) }.to raise_error(ArgumentError, /starts/)
    expect { described_class.validate!(scope.merge("missing_periods" => "zero")) }.to raise_error(ArgumentError)
    expect { described_class.build(grain: "day", timezone: "date_only", from: Date.new(2026, 11, 1), to: Date.new(2026, 10, 1)) }.to raise_error(ArgumentError, /reversed/)
    expect(described_class.warnings(scope).join).to include("Boundary months", "not zero")
  end

  it "keeps an unknown missing month out of the data and refuses to connect across it" do
    scope = described_class.build(grain: "month", timezone: "date_only")
    result = WulinAgent::AnalysisResult.build(title: "Observed measures",
      rows: [{id: "2026-01-01", label: "January", value: 4}, {id: "2026-03-01", label: "March", value: 6}],
      dimension: {name: "period", label: "Period", type: "temporal"},
      measure: {name: "units", label: "Units", additive: true},
      scope: {source: "host", coverage: "complete", description: "Authorized observations", temporal: scope}, task: "time_series", presentation: "line")
    expect(result.dig("dataset", "rows").map { |row| row["id"] }).to eq(%w[2026-01-01 2026-03-01])
    expect(result["presentation"]).to include("type" => "table", "reason" => "missing_periods")
    expect(result["warnings"].join).to include("not zero")
  end
end
