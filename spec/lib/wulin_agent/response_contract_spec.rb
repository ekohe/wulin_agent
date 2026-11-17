# frozen_string_literal: true

require "spec_helper"
require "active_support/all"
require_relative "../../../lib/wulin_agent/grid_result"
require_relative "../../../lib/wulin_agent/grid_access"
require_relative "../../../lib/wulin_agent/record_input"

RSpec.describe "Response contract helpers" do
  let(:column) { Struct.new(:name, :label, :choices).new("state", "Availability", %w[busy available]) }
  let(:grid) { Struct.new(:controller, :columns).new("resources", [column]) }

  it "labels actual query filters without mutating the supplied filter" do
    filters = [{"column" => "state", "operator" => "equals", "value" => "available"}]
    scope = WulinAgent::GridResult.scope(grid, filters)
    expect(scope).to include("source" => "resources")
    expect(scope["filters"].first).to include("label" => "Availability", "value" => "available")
    expect(filters.first).not_to have_key("label")
    expect(WulinAgent::GridResult.scope(grid, nil)["filters"]).to eq([])
  end

  it "validates choices under the requested operation's authorization" do
    fake_catalog = Class.new
    fake_catalog.define_singleton_method(:find) { |_| nil }
    stub_const("WulinAgent::Catalog", fake_catalog)
    allow(WulinAgent::Catalog).to receive(:find).with("resources").and_return(grid)
    actor = Object.new
    expect(WulinAgent::GridAccess).to receive(:authorized?).with(actor, grid, "update").and_return(true)
    error = WulinAgent::RecordInput.error({"controller" => "resources", "attributes" => {"state" => "unknown"}}, actor, operation: "update")
    expect(error).to include("Availability", "busy, available", "No record was changed")
  end
end
