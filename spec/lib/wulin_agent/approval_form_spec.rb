# frozen_string_literal: true

require "rails_helper"

RSpec.describe WulinAgent::ApprovalForm do
  let(:admin) { User.create!(email: "forms@example.com", admin: true) }

  before do
    load_dummy_grids
    WulinAgent::Catalog.reset!
  end

  it "describes only the proposed attributes, retaining types and choices" do
    spec = WulinAgent::ToolRegistry.find("update_record", admin)
    original = Marshal.dump(spec.params_schema)
    form = described_class.build(spec, {"controller" => "people", "id" => 1,
      "attributes" => {"age" => 25, "job" => "Developer", "vip" => false}}, user: admin)
    properties = form.dig("schema", "properties")

    expect(form["version"]).to eq(1)
    expect(properties["controller"]["readOnly"]).to be(true)
    expect(properties["id"]["readOnly"]).to be(true)
    expect(properties.dig("attributes", "properties").keys).to contain_exactly("age", "job", "vip")
    expect(properties.dig("attributes", "properties", "age", "type")).to eq("integer")
    expect(properties.dig("attributes", "properties", "vip", "type")).to eq("boolean")
    expect(properties.dig("attributes", "properties", "job", "enum")).to eq(PersonGrid::JOBS)
    expect(Marshal.dump(spec.params_schema)).to eq(original)
  end

  it "orders proposed fields by the host schema rather than model argument order" do
    spec = WulinAgent::ToolRegistry.find("create_record", admin)
    form = described_class.build(spec, {"controller" => "people", "attributes" => {"job" => "Developer", "first_name" => "Preview"}}, user: admin)
    expect(form.dig("schema", "properties", "attributes", "properties").keys).to eq(%w[first_name job])
    expect(form.dig("schema", "properties", "attributes", "x-field-order")).to eq(%w[first_name job])
    expect(form.dig("schema", "properties", "controller", "title")).to eq("Resource")
  end

  it "does not expose grid fields without authorization" do
    spec = WulinAgent::ToolRegistry.find("create_record", admin)
    allow(WulinAgent::GridAccess).to receive(:authorized?).and_return(false)
    form = described_class.build(spec, {"controller" => "people", "attributes" => {"age" => 25}}, user: admin)

    expect(form.dig("schema", "properties", "attributes")).not_to have_key("properties")
  end

  it "keeps unknown proposed fields for JSON fallback rather than dropping their values" do
    spec = WulinAgent::ToolRegistry.find("create_record", admin)
    params = {"controller" => "people", "attributes" => {"unknown" => {"nested" => 1}}}
    form = described_class.build(spec, params, user: admin)

    expect(form.dig("schema", "properties", "attributes", "properties")).to eq({})
    expect(params["attributes"]).to eq("unknown" => {"nested" => 1})
  end

  it "supports host tool schemas without any grid dependency" do
    schema = {properties: {enabled: {type: "boolean"}}, required: ["enabled"]}
    spec = WulinAgent::ToolSpec.new(name: "host_action", params_schema: schema)
    expect(WulinAgent::Catalog).not_to receive(:find)

    expect(described_class.build(spec, {"enabled" => false}, user: admin)).to eq(
      "version" => 1, "schema" => {"type" => "object", "properties" => {"enabled" => {"type" => "boolean"}}, "required" => ["enabled"]}
    )
  end
end
