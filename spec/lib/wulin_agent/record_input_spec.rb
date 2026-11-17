# frozen_string_literal: true

require "rails_helper"

RSpec.describe "Record request semantics" do
  let(:admin) { User.create!(email: "record-input@example.com", admin: true) }
  before {
    load_dummy_grids
    WulinAgent::Catalog.reset!
    WulinAgent::ToolRegistry.reset!
  }
  it "rejects invalid choices before issuing an approval or writing" do
    tool = WulinAgent::ToolRegistry.find("create_record", admin)
    expect { @result = tool.execute({"controller" => "people", "attributes" => {"first_name" => "Input", "job" => "QA"}}, admin) }.not_to change(Person, :count)
    expect(@result["error"]).to include("not an available choice", "Developer")
    expect(@result["status"]).to be_nil
  end
  it "answers counts using the full matching total and a bounded read" do
    Person.create!(first_name: "One", job: "Developer")
    Person.create!(first_name: "Two", job: "PM")
    tool = WulinAgent::ToolRegistry.find("list_records", admin)
    result = tool.execute({"controller" => "people", "result_view" => "count", "filters" => [{"column" => "job", "operator" => "equals", "value" => "Developer"}]}, admin)
    expect(result).to include("display" => "metric", "value" => 1)
    expect(result).not_to have_key("rows")
    expect(result.dig("scope", "filters").first["value"]).to eq("Developer")
  end
end
