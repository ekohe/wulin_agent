# frozen_string_literal: true

require "rails_helper"
require "wulin_agent/list_records_filter_normalizer"

RSpec.describe WulinAgent::ListRecordsFilterNormalizer do
  describe ".normalize" do
    it "returns nil when filters are nil" do
      expect(described_class.normalize(nil)).to be_nil
    end

    it "maps starts_with to grid equals" do
      result = described_class.normalize(
        [{"column" => "title", "value" => "Semi", "operator" => "starts_with"}]
      )

      expect(result).to eq(
        [{"column" => "title", "value" => "Semi", "operator" => "equals"}]
      )
    end

    it "wraps include values for substring search" do
      result = described_class.normalize(
        [{"column" => "content", "value" => "技术目录", "operator" => "include"}]
      )

      expect(result.first["operator"]).to eq("include")
      expect(result.first["value"]).to eq("%技术目录%")
    end

    it "treats contains like include" do
      result = described_class.normalize(
        [{"column" => "content", "value" => "foo", "operator" => "contains"}]
      )

      expect(result.first).to include("operator" => "include", "value" => "%foo%")
    end

    it "does not wrap include when the value already has %" do
      result = described_class.normalize(
        [{"column" => "content", "value" => "%40%tech%", "operator" => "include"}]
      )

      expect(result.first["value"]).to eq("%40%tech%")
    end

    it "passes equals through unchanged" do
      result = described_class.normalize(
        [{"column" => "status", "value" => "2", "operator" => "equals"}]
      )

      expect(result).to eq(
        [{"column" => "status", "value" => "2", "operator" => "equals"}]
      )
    end

    it "defaults operator to equals" do
      result = described_class.normalize([{"column" => "id", "value" => "12"}])

      expect(result.first["operator"]).to eq("equals")
    end

    it "escapes LIKE metacharacters in wrapped values" do
      result = described_class.normalize(
        [{"column" => "content", "value" => "a_b", "operator" => "include"}]
      )

      expect(result.first["value"]).to eq("%#{ActiveRecord::Base.sanitize_sql_like("a_b")}%")
    end

    it "embeds gte/lte for numeric comparison" do
      gte = described_class.normalize([{"column" => "content_length", "value" => "800", "operator" => "gte"}])
      lte = described_class.normalize([{"column" => "content_length", "value" => "5000", "operator" => "lte"}])

      expect(gte).to eq(
        [{"column" => "content_length", "value" => ">=800", "operator" => "equals"}]
      )
      expect(lte.first["value"]).to eq("<=5000")
    end

    it "does not double-embed when the value already has a comparison prefix" do
      result = described_class.normalize(
        [{"column" => "age", "value" => ">=30", "operator" => "gte"}]
      )

      expect(result.first["value"]).to eq(">=30")
    end

    it "expands between into gte and lte filters" do
      result = described_class.normalize(
        [
          {
            "column" => "age",
            "operator" => "between",
            "value_from" => "18",
            "value_to" => "65"
          }
        ]
      )

      expect(result).to eq(
        [
          {"column" => "age", "value" => ">=18", "operator" => "equals"},
          {"column" => "age", "value" => "<=65", "operator" => "equals"}
        ]
      )
    end

    it "returns an error when between is missing bounds" do
      result = described_class.normalize(
        [{"column" => "age", "operator" => "between", "value_from" => "1"}]
      )

      expect(result["error"]).to include("value_from", "value_to")
    end

    it "returns an error when column is missing" do
      result = described_class.normalize([{"value" => "x"}])

      expect(result["error"]).to include("column is required")
    end

    it "returns an error when value is missing" do
      result = described_class.normalize([{"column" => "title"}])

      expect(result["error"]).to include("requires value")
    end

    it "returns an error for an unknown operator" do
      result = described_class.normalize(
        [{"column" => "title", "value" => "x", "operator" => "regex"}]
      )

      expect(result["error"]).to include("Unknown filter operator")
    end

    it "returns an error for an unknown column when grid is given" do
      grid = double("grid", columns: [], grid_class: double(model: nil))

      result = described_class.normalize(
        [{"column" => "nope", "value" => "1"}],
        grid: grid
      )

      expect(result["error"]).to include("Unknown column", "nope")
    end

    it "rejects a display string on a belongs_to column" do
      schedule_class = Class.new do
        def self.model_name
          ActiveModel::Name.new(self, nil, "Schedule")
        end
      end
      reflection = instance_double(
        "ActiveRecord::Reflection::BelongsToReflection",
        foreign_key: "schedule_id",
        klass: schedule_class
      )
      column = WulinAgent::ColumnDescriptor.new(
        name: :schedule,
        label: "Schedule",
        sql_type: :belongs_to,
        filterable: true,
        sortable: true,
        reflection: reflection
      )
      model = double("Routine", reflect_on_association: reflection)
      grid = double("grid", columns: [column], grid_class: double(model: model))

      result = described_class.normalize(
        [{"column" => "schedule", "value" => "Morning_Block", "operator" => "equals"}],
        grid: grid
      )

      expect(result["error"]).to include("numeric id", "display name", "list_records", "schedules")
    end

    it "allows numeric id strings on a belongs_to column" do
      reflection = instance_double(
        "ActiveRecord::Reflection::BelongsToReflection",
        foreign_key: "schedule_id",
        klass: Class.new
      )
      column = WulinAgent::ColumnDescriptor.new(
        name: :schedule,
        sql_type: :belongs_to,
        filterable: true,
        reflection: reflection
      )
      grid = double("grid", columns: [column], grid_class: double(model: double(reflect_on_association: reflection)))

      result = described_class.normalize(
        [{"column" => "schedule", "value" => "42", "operator" => "equals"}],
        grid: grid
      )

      expect(result).to eq([{"column" => "schedule", "value" => "42", "operator" => "include"}])
    end

    it "allows hash id values on a belongs_to column" do
      reflection = instance_double(
        "ActiveRecord::Reflection::BelongsToReflection",
        foreign_key: "schedule_id",
        klass: Class.new
      )
      column = WulinAgent::ColumnDescriptor.new(
        name: :schedule,
        sql_type: :belongs_to,
        filterable: true,
        reflection: reflection
      )
      grid = double("grid", columns: [column], grid_class: double(model: double(reflect_on_association: reflection)))

      result = described_class.normalize(
        [{"column" => "schedule", "value" => {"id" => 42}, "operator" => "equals"}],
        grid: grid
      )

      expect(result).to eq([{"column" => "schedule", "value" => "42", "operator" => "include"}])
    end

    it "maps not_equals on a belongs_to id to grid exclude" do
      reflection = instance_double(
        "ActiveRecord::Reflection::BelongsToReflection",
        foreign_key: "schedule_id",
        klass: Class.new
      )
      column = WulinAgent::ColumnDescriptor.new(
        name: :schedule,
        sql_type: :belongs_to,
        filterable: true,
        reflection: reflection
      )
      grid = double("grid", columns: [column], grid_class: double(model: double(reflect_on_association: reflection)))

      result = described_class.normalize(
        [{"column" => "schedule", "value" => "7", "operator" => "not_equals"}],
        grid: grid
      )

      expect(result).to eq([{"column" => "schedule", "value" => "7", "operator" => "exclude"}])
    end

    it "does not wrap include in % for belongs_to id filters" do
      reflection = instance_double(
        "ActiveRecord::Reflection::BelongsToReflection",
        foreign_key: "schedule_id",
        klass: Class.new
      )
      column = WulinAgent::ColumnDescriptor.new(
        name: :schedule,
        sql_type: :belongs_to,
        filterable: true,
        reflection: reflection
      )
      grid = double("grid", columns: [column], grid_class: double(model: double(reflect_on_association: reflection)))

      result = described_class.normalize(
        [{"column" => "schedule", "value" => "23", "operator" => "include"}],
        grid: grid
      )

      expect(result).to eq([{"column" => "schedule", "value" => "23", "operator" => "include"}])
    end

    it "does not reject display strings on string columns" do
      column = double(name: :title, sql_type: :string, filterable: true, table_column?: true)
      grid = double("grid", columns: [column], grid_class: double(model: nil))

      result = described_class.normalize(
        [{"column" => "title", "value" => "Next_Telecom", "operator" => "equals"}],
        grid: grid
      )

      expect(result).to eq(
        [{"column" => "title", "value" => "Next_Telecom", "operator" => "equals"}]
      )
    end

    it "rejects date range operators when grid column is datetime" do
      column = double(
        name: :published_at,
        sql_type: :datetime,
        filterable: true,
        table_column?: true
      )
      grid = double("grid", columns: [column], grid_class: double(model: nil))

      result = described_class.normalize(
        [{"column" => "published_at", "value" => "2026-10-15", "operator" => "gte"}],
        grid: grid
      )

      expect(result["error"]).to include("not supported", "published_at")
    end
  end
end
