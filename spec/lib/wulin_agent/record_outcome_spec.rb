# frozen_string_literal: true

require "rails_helper"

RSpec.describe WulinAgent::RecordOutcome do
  let(:admin) { User.create!(email: "outcome@example.com", admin: true) }
  let(:grid) { WulinAgent::Catalog.find("people") }
  let(:person) { Person.create!(first_name: "Outcome", job: "PM") }
  before {
    load_dummy_grids
    WulinAgent::Catalog.reset!
  }

  def snapshot
    described_class.attach({"success" => true, "id" => person.id}, grid: grid, operation: "create", user: admin, attributes: {"first_name" => "Outcome", "job" => "PM"})
  end

  it "returns persisted values including defaults through the authorized host read" do
    result = snapshot
    expect(result.dig("record", "state")).to eq("saved")
    fields = result.dig("record", "fields").index_by { |f| f["name"] }
    expect(fields.dig("first_name", "value")).to eq("Outcome")
    expect(fields.dig("job", "requested")).to be(true)
    expect(fields.dig("age", "value")).to eq(18)
    expect(fields.dig("status", "value")).to eq("busy")
    expect(fields.dig("vip", "value")).to be(false)
  end

  it "does not turn a committed write into failure when the snapshot read fails" do
    allow(WulinAgent::GridDispatcher).to receive(:call).and_raise(StandardError, "Host read failed")
    result = snapshot
    expect(result["success"]).to be(true)
    expect(result.dig("record", "state")).to eq("unavailable")
    expect(result.dig("record", "fields").map { |f| f["origin"] }.uniq).to eq(["submitted"])
  end

  it "does not read or expose saved fields without read access" do
    allow(WulinAgent::GridAccess).to receive(:authorized?).with(admin, grid, "read").and_return(false)
    expect(WulinAgent::GridDispatcher).not_to receive(:call)
    expect(snapshot.dig("record", "state")).to eq("unavailable")
  end

  it "never attaches success metadata to a failed host write" do
    expect(described_class.attach({"error" => "Invalid"}, grid: grid, operation: "create", user: admin)).to eq("error" => "Invalid")
  end

  it "preserves exact saved bigint values, decimals and receipt IDs across JSON" do
    identifier = 9_007_199_254_740_993
    row = {"id" => identifier, "first_name" => "Outcome", "job" => "PM",
           "budget" => identifier, "amount" => BigDecimal("90071992547409.93")}
    payload = {"display" => "grid", "total" => 1, "columns" => row.keys.map { |name| {"name" => name, "label" => name.humanize} }, "rows" => [row]}
    allow(WulinAgent::GridDispatcher).to receive(:call).and_return(payload)
    outcome = described_class.attach({"success" => true, "id" => identifier}, grid: grid,
      operation: "create", user: admin, attributes: {"first_name" => "Outcome", "job" => "PM"})
    decoded = JSON.parse(outcome.to_json)
    expect(decoded.dig("record", "state")).to eq("saved")
    fields = decoded.dig("record", "fields").index_by { |field| field["name"] }
    expect(decoded.dig("receipt", "id")).to eq("9007199254740993")
    expect(fields.dig("budget", "value")).to eq("9007199254740993")
    expect(fields.dig("amount", "value")).to eq("90071992547409.93")
    expect(outcome["id"]).to eq(identifier)
  end
end
