# frozen_string_literal: true

require "rails_helper"

RSpec.describe WulinAgent::GridAnalysis do
  self.use_transactional_tests = false

  around do |example|
    ActiveRecord::Base.transaction(isolation: :repeatable_read) do
      example.run
      raise ActiveRecord::Rollback
    end
  end

  let(:admin) { User.create!(email: "counts@example.com", admin: true) }
  before do
    load_dummy_grids
    WulinAgent::Catalog.reset!
  end

  def analyze(**options)
    described_class.call({"controller" => "people", "group_by" => "job"}.merge(options.stringify_keys), admin)
  end

  it "counts more than one page via the host controller with the same permissions" do
    Person.insert_all!(Array.new(251) { |i| {first_name: "P#{i}", job: i.even? ? "Developer" : "PM"} })
    result = analyze(task: "ranking")
    expect(result["error"]).to be_nil
    expect(result.dig("dataset", "rows").map { |row| row["value"] }).to eq([126, 125])
    expect(result.dig("dataset", "scope", "matched_records")).to eq(251)
    expect(result.dig("presentation", "type")).to eq("bar")
  end

  it "applies actual grid filters and preserves table-only preference" do
    Person.create!(first_name: "A", job: "Developer")
    Person.create!(first_name: "B", job: "PM")
    result = analyze(filters: [{"column" => "job", "value" => "PM", "operator" => "equals"}], presentation: "table")
    expect(result.dig("dataset", "total")).to eq(1)
    expect(result.dig("dataset", "rows").first["label"]).to eq("PM")
    expect(result.dig("presentation", "type")).to eq("table")
  end

  it "distinguishes missing values, preserves zero and handles an empty source" do
    expect(analyze.dig("presentation", "reason")).to eq("empty_data")
    Person.create!(first_name: "A", age: 0)
    Person.create!(first_name: "B", job: nil)
    expect(analyze.dig("dataset", "total")).to eq(2)
    expect(analyze.dig("dataset", "scope", "missing_dimension")).to eq(2)
    expect(analyze(group_by: "age").dig("dataset", "rows").map { |row| row["label"] }).to include("0")
  end

  it "refuses formatted timestamps that omit their UTC offset" do
    Person.create!(first_name: "A", birthdate: "2026-11-05")
    result = analyze(group_by: "birthdate", task: "time_series", time_bucket: "month")
    expect(result["error"]).to include("explicit UTC offset")
  end

  it "buckets authorized timestamp values in the declared host timezone" do
    tool = WulinAgent::ToolSpec.new(name: "list_records", callable: ->(*) {
      {"total" => 2, "columns" => [{"name" => "id"}, {"name" => "birthdate"}],
       "rows" => [{"id" => 1, "birthdate" => "2026-11-05T00:00:00Z"}, {"id" => 2, "birthdate" => "2026-10-01T00:00:00Z"}]}
    })
    allow(WulinAgent::MetaGridTools).to receive(:build).and_return([tool])
    result = analyze(group_by: "birthdate", task: "time_series", time_bucket: "month")
    expect(result["error"]).to be_nil
    expect(result.dig("presentation", "type")).to eq("line")
    expect(result.dig("dataset", "rows").map { |row| row["id"] }).to eq(%w[2026-10-01 2026-11-01])
    expect(result.dig("dataset", "scope", "temporal", "timezone")).to eq(Time.zone.tzinfo.name)
  end

  it "refuses access, unknown columns and unsupported requests" do
    reader = User.create!(email: "reader-counts@example.com", admin: false)
    expect(described_class.call({"controller" => "people", "group_by" => "job"}, reader)["error"]).to include("Unauthorized")
    expect(analyze(group_by: "secret")["error"]).to include("visible")
    expect(analyze(task: "time_series")["error"]).to include("date")
    expect(analyze(limit: 100)["error"]).to include("limit")
  end

  it "rejects over-limit and inconsistent pagination instead of claiming a full result" do
    tool = WulinAgent::ToolSpec.new(name: "list_records", mutating: false, callable: ->(*) { {"total" => 5001, "rows" => []} })
    allow(WulinAgent::MetaGridTools).to receive(:build).and_return([tool])
    expect(analyze["error"]).to include("host aggregate")
    tool.callable = ->(*) { {"total" => 2, "rows" => [], "columns" => [{"name" => "id"}, {"name" => "job"}]} }
    expect(analyze["error"]).to include("inconsistent")
  end

  it "does not allow extra host row restrictions to be bypassed" do
    Person.create!(first_name: "Visible", job: "PM")
    Person.create!(first_name: "Hidden", job: "Developer")
    allow_any_instance_of(PeopleController).to receive(:index).and_wrap_original do |original, *args|
      # The host's own authorized query may return a subset of the model table.
      original.receiver.params["filters"] = [{"column" => "first_name", "operator" => "equals", "value" => "Visible"}]
      original.call(*args)
    end
    expect(analyze.dig("dataset", "total")).to eq(1)
    expect(Person.count).to eq(2)
  end
  it "groups full values even when ordinary list results truncate text" do
    previous = WulinAgent.config.list_records_text_max_chars
    WulinAgent.config.list_records_text_max_chars = 3
    Person.create!(first_name: "ABC-one")
    Person.create!(first_name: "ABC-two")
    result = analyze(group_by: "first_name")
    expect(result["error"]).to be_nil
    expect(result.dig("dataset", "rows").map { |row| [row["label"], row["value"]] }).to contain_exactly(["ABC-one", 1], ["ABC-two", 1])
    expect(result.dig("dataset", "scope", "consistency")).to eq("repeatable_read")
  ensure
    WulinAgent.config.list_records_text_max_chars = previous
  end

  it "rejects a host response that still truncates the grouping value" do
    tool = WulinAgent::ToolSpec.new(name: "list_records", mutating: false, callable: ->(*) {
      {"total" => 1, "rows" => [{"id" => 1, "job" => "Devel…", "_truncated_columns" => ["job"]}],
       "columns" => [{"name" => "id"}, {"name" => "job"}]}
    })
    allow(WulinAgent::MetaGridTools).to receive(:build).and_return([tool])
    expect(analyze["error"]).to include("truncated grouping values")
  end

  it "does not query records inside an existing read-committed transaction" do
    connection = ActiveRecord::Base.connection
    allow(connection).to receive(:select_value).with("SHOW transaction_isolation").and_return("read committed")
    expect(WulinAgent::MetaGridTools).not_to receive(:build)
    expect(analyze["error"]).to include("existing transaction is read committed")
  end
end
