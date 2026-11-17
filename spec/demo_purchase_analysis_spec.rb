# frozen_string_literal: true

require "rails_helper"
require_relative "dummy/db/demo_bss_seeds"

RSpec.describe DemoPurchaseAnalysis do
  self.use_transactional_tests = false

  around do |example|
    ActiveRecord::Base.transaction(isolation: :repeatable_read) do
      example.run
      raise ActiveRecord::Rollback
    end
  end

  let(:admin) { User.create!(email: "purchase-report@example.com", admin: true) }
  before do
    DemoBssSeeds.call
    WulinAgent::Catalog.reset!
  end

  it "returns the known October ranking through the same generic analysis result" do
    result = described_class.call({"date_from" => "2026-10-01", "date_to" => "2026-10-31"}, admin)
    expect(result["error"]).to be_nil
    expect(result["display"]).to eq("analysis")
    expect(result.dig("presentation", "type")).to eq("bar")
    expect(result.dig("dataset", "rows").map { |row| row["value"] }).to eq([250, 200, 150, 100, 100])
    expect(result.dig("dataset", "total")).to eq(1000)
    expect(result.dig("dataset", "selected_total")).to eq(800)
    expect(result.dig("dataset", "scope", "matched_records")).to eq(80)
  end

  it "computes monthly quantity on the server without inventing zero months" do
    result = described_class.call({"task" => "time_series", "time_bucket" => "month", "date_from" => "2026-01-01", "date_to" => "2026-12-31", "presentation" => "line"}, admin)
    expect(result["error"]).to be_nil
    expect(result.dig("dataset", "rows").map { |r| [r["id"], r["value"]] }).to eq([["2026-09-01", 700], ["2026-10-01", 1000]])
    expect(result.dig("dataset", "total")).to eq(1700)
    expect(result.dig("presentation", "type")).to eq("line")
    expect(result.dig("dataset", "scope", "temporal", "period")).to eq("from" => "2026-01-01", "to" => "2026-12-31")
    expect(result["warnings"].join).to include("Missing periods are not zero")
  end

  it "retains partial month boundaries and exact revenue aggregation" do
    result = described_class.call({"task" => "time_series", "time_bucket" => "month", "metric" => "revenue", "date_from" => "2026-10-02", "date_to" => "2026-10-15"}, admin)
    expected = DemoBooking.joins(:demo_commentary_position).where(status: "confirmed", demo_commentary_positions: {product_type: "commentary"}, booked_on: Date.new(2026, 10, 2)..Date.new(2026, 10, 15)).sum("quantity * unit_price_cents")
    expect(result.dig("dataset", "total")).to eq(BigDecimal(expected.to_s) / 100)
    expect(result["presentation"]).to include("type" => "table", "reason" => "insufficient_time_points")
    expect(result["warnings"].join).to include("Boundary months")
  end

  it "keeps an explicitly empty temporal scope empty" do
    result = described_class.call({"task" => "time_series", "time_bucket" => "month", "date_from" => "2027-02-01", "date_to" => "2027-02-28"}, admin)
    expect(result.dig("dataset", "rows")).to eq([])
    expect(result.dig("dataset", "total")).to eq(0)
    expect(result.dig("dataset", "scope", "temporal", "period", "from")).to eq("2027-02-01")
  end

  it "does not assume October and keeps same-name customers distinct" do
    result = described_class.call({"limit" => 20}, admin)
    expect(result.dig("dataset", "total")).to eq(1700)
    expect(result.dig("dataset", "rows").first["value"]).to eq(950)
    expect(result.dig("dataset", "rows").count { |row| row["label"].start_with?("Atlas Media") }).to eq(2)
    expect(result.dig("dataset", "scope", "description")).to include("all available dates")
  end

  it "supports a different business metric and table-only preference" do
    result = described_class.call({"metric" => "revenue", "date_from" => "2026-10-01", "date_to" => "2026-10-31", "presentation" => "table"}, admin)
    expect(result.dig("dataset", "rows").first).to include("id" => "DEMO-C03", "value" => 30_000)
    expect(result.dig("dataset", "total")).to eq(124_000)
    expect(result.dig("presentation", "type")).to eq("table")
  end

  def precision_booking(code, quantity:, cents:)
    row = DemoBooking.where(status: "confirmed").first.dup
    row.assign_attributes(code: code, booked_on: Date.new(2028, 1, 1), quantity: quantity, unit_price_cents: cents)
    row.save!
  end

  it "aggregates fractional revenue exactly before JSON number transport" do
    precision_booking("PRECISION-A", quantity: 3, cents: 1)
    precision_booking("PRECISION-B", quantity: 7, cents: 2)
    result = described_class.call({"metric" => "revenue", "date_from" => "2028-01-01", "date_to" => "2028-01-31"}, admin)
    expect(result["error"]).to be_nil
    expect(JSON.parse(result.to_json).dig("dataset", "total")).to eq(0.17)
  end

  it "rejects unsafe revenue without overflowing the SQL multiplication" do
    precision_booking("PRECISION-LARGE", quantity: 2_000_000_000, cents: 9_000_000_000_000_000_000)
    result = described_class.call({"metric" => "revenue", "date_from" => "2028-01-01", "date_to" => "2028-01-31"}, admin)
    expect(result["error"]).to include("safe chart numeric range")
  end

  it "does not round away cents at a large chart magnitude" do
    precision_booking("PRECISION-CENTS", quantity: 1, cents: 9_007_199_254_740_991)
    result = described_class.call({"metric" => "revenue", "date_from" => "2028-01-01", "date_to" => "2028-01-31"}, admin)
    expect(result["error"]).to include("cannot be represented safely")
  end

  it "uses the complete filtered denominator for an October top-five donut" do
    result = described_class.call({"date_from" => "2026-10-01", "date_to" => "2026-10-31", "presentation" => "donut"}, admin)
    expect(result.dig("presentation", "type")).to eq("donut")
    composition = result.dig("presentation", "composition")
    expect(composition["denominator"]).to eq(1000)
    expect(composition["parts"].map { |p| p["share"] }).to eq([0.25, 0.2, 0.15, 0.1, 0.1, 0.2])
    expect(composition["parts"].last).to include("value" => 200, "group_count" => 3)
    all_dates = described_class.call({"presentation" => "donut"}, admin)
    expect(all_dates.dig("presentation", "composition", "denominator")).to eq(1700)
  end

  it "refuses unprivileged access even if a previously built tool is retained" do
    reader = User.create!(email: "no-report@example.com", admin: false)
    expect(described_class.tools(reader)).to eq([])
    tool = described_class.tools(admin).first
    expect(tool.execute({}, reader)["error"]).to include("administrator")
  end

  it "rejects mixed-currency revenue without affecting quantity shares" do
    # Simulate an imported row bypassing the demo's CNY-only form validation.
    DemoBooking.where(status: "confirmed", booked_on: Date.new(2026, 10, 1)..Date.new(2026, 10, 31)).first.update_column(:currency, "USD")
    params = {"date_from" => "2026-10-01", "date_to" => "2026-10-31", "presentation" => "donut"}
    expect(described_class.call(params.merge("metric" => "revenue"), admin)["error"]).to include("different currencies")
    expect(described_class.call(params, admin).dig("presentation", "composition", "denominator")).to eq(1000)
  end

  it "rejects invalid metrics, reversed periods and invalid chart preferences" do
    expect(described_class.call({"metric" => "arbitrary_sql"}, admin)).to have_key("error")
    expect(described_class.call({"date_from" => "2026-11-01", "date_to" => "2026-10-01"}, admin)).to have_key("error")
    expect(described_class.call({"presentation" => "unknown"}, admin)).to have_key("error")
  end
  it "does not treat an existing read-committed transaction as a consistent report" do
    admin # Create the actor before installing the isolation probe.
    connection = DemoBooking.connection
    allow(connection).to receive(:select_value).with("SHOW transaction_isolation").and_return("read committed")
    expect(described_class).not_to receive(:result)
    expect(described_class.call({}, admin)["error"]).to include("existing transaction is read committed")
  end
end
