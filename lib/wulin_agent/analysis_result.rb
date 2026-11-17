# frozen_string_literal: true

require "bigdecimal"

module WulinAgent
  # A host constructs data and scope; the model can request a presentation but
  # cannot promote supplied chart numbers into a trusted host analysis result.
  class AnalysisResult
    TASKS = %w[ranking comparison time_series composition].freeze
    VIEWS = %w[auto bar line pie donut table text].freeze
    ORDERS = %w[highest lowest].freeze
    MAX_ROWS = 1000
    MAX_JSON_NUMBER = (2**53) - 1

    def self.json_numeric?(value)
      value.is_a?(Integer) || value.is_a?(Float) || value.is_a?(BigDecimal)
    end

    def self.build(title:, rows:, dimension:, measure:, scope:, task: "comparison", presentation: "auto", limit: 10, order: "highest")
      new(title, rows, dimension, measure, scope, task, presentation, limit, order).build
    rescue ArgumentError, TypeError, KeyError => e
      {"error" => e.message}
    end

    def initialize(title, rows, dimension, measure, scope, task, presentation, limit, order)
      raise ArgumentError, "Unsupported analysis task" unless TASKS.include?(task)
      raise ArgumentError, "Unsupported presentation preference" unless VIEWS.include?(presentation)
      raise ArgumentError, "Analysis needs at most #{MAX_ROWS} grouped rows" unless rows.is_a?(Array) && rows.size <= MAX_ROWS
      raise ArgumentError, "limit must be between 1 and 20" unless limit.is_a?(Integer) && limit.between?(1, 20)
      raise ArgumentError, "order must be highest or lowest" unless ORDERS.include?(order)
      raise ArgumentError, "order lowest applies to ranking only" if order == "lowest" && task != "ranking"

      @title = title.to_s
      @rows = rows.map do |row|
        raise ArgumentError, "Analysis rows must be objects" unless row.is_a?(Hash)
        point = row.deep_stringify_keys
        unless point["id"].is_a?(String) && point["id"].present? && point["label"].is_a?(String) && self.class.json_numeric?(point["value"]) && point["value"].finite?
          raise ArgumentError, "Analysis rows need string id/label and a finite numeric value"
        end
        point.slice("id", "label", "value")
      end
      raise ArgumentError, "Analysis entity IDs must be unique" if @rows.map { |row| row["id"] }.uniq.size != @rows.size
      raise ArgumentError, "Analysis metadata must be objects" unless [dimension, measure, scope].all? { |item| item.is_a?(Hash) }
      @dimension, @measure, @scope = [dimension, measure, scope].map(&:deep_stringify_keys)
      @dimension = {"name" => "category", "label" => "Category"}.merge(@dimension)
      @measure = {"name" => "value", "label" => "Value", "unit" => "number"}.merge(@measure)
      unless [@dimension, @measure].all? { |metadata| %w[name label].all? { |key| metadata[key].is_a?(String) } }
        raise ArgumentError, "Analysis field names and labels must be text"
      end
      if @scope.key?("summary") && (!@scope["summary"].is_a?(String) || @scope["summary"].length > 240)
        raise ArgumentError, "Analysis scope summary must be short text"
      end
      if @scope.key?("source_label") && !@scope["source_label"].is_a?(String)
        raise ArgumentError, "Analysis source label must be text"
      end
      raise ArgumentError, "Unsupported dimension type" unless %w[nominal ordinal temporal].include?(@dimension["type"])
      if @dimension["type"] == "temporal"
        @rows.each { |row| Date.iso8601(row["id"]) }
      end
      raise ArgumentError, "Analysis scope needs source, coverage and description" unless %w[source coverage description].all? { |key| @scope[key].is_a?(String) && @scope[key].present? }
      raise ArgumentError, "Unsupported coverage" unless %w[complete partial unknown].include?(@scope["coverage"])
      @task, @preference, @limit, @order = task, presentation, limit, order
      raise ArgumentError, "Time series needs a temporal dimension" if @task == "time_series" && @dimension["type"] != "temporal"
      TemporalScope.validate!(@scope["temporal"], rows: @rows) if @dimension["type"] == "temporal"
    end

    def build
      ordered = if @order == "lowest"
        @rows.sort_by { |row| [row["value"], row["id"]] }
      elsif %w[ranking composition].include?(@task) || %w[pie donut].include?(@preference)
        @rows.sort_by { |row| [-row["value"], row["id"]] }
      elsif @dimension["type"] == "temporal"
        @rows.sort_by { |row| row["id"] }
      else
        @rows
      end
      # Truncating a time axis would hide history. Require a table for long series.
      selected = (@task == "time_series") ? ordered : ordered.first(@limit)
      dataset = {
        "dimension" => @dimension, "measure" => @measure, "rows" => selected,
        "scope" => @scope, "group_count" => ordered.size,
        "selection" => {"returned" => selected.size, "limited" => selected.size < ordered.size}
      }
      if @measure["additive"] == true
        dataset["total"] = @rows.sum { |row| row["value"] }
        dataset["selected_total"] = selected.sum { |row| row["value"] }
      end
      raise ArgumentError, "Analysis total must be finite" if dataset["total"] && !dataset["total"].finite?
      composition = composition_for(selected, ordered.drop(selected.size), dataset["total"])
      type, reason = choose_view(selected, ordered.size, composition)
      # Ranking chooses membership, but a line must connect those points in
      # time order rather than travelling backwards along the time axis.
      dataset["rows"] = selected.sort_by { |row| row["id"] } if type == "line"
      presentation = {"type" => type, "requested" => @preference, "reason" => reason, "task" => @task}
      presentation["order"] = @order if @order == "lowest"
      presentation["composition"] = composition if %w[pie donut].include?(type)
      serialize_numbers!(dataset, presentation)
      result = {
        "display" => "analysis", "version" => 1, "title" => @title,
        "dataset" => dataset,
        "presentation" => presentation
      }
      TemporalScope.apply(result)
    end

    private

    # Rails encodes BigDecimal as strings. Keep aggregation exact, then expose
    # finite JSON numbers to charts without rounding away significant decimals.
    def serialize_numbers!(dataset, presentation)
      dataset["rows"] = dataset["rows"].map { |row| row.merge("value" => json_number(row["value"])) }
      %w[total selected_total].each { |key| dataset[key] = json_number(dataset[key]) if dataset.key?(key) }
      composition = presentation["composition"]
      return unless composition

      composition["denominator"] = json_number(composition["denominator"])
      composition["parts"] = composition["parts"].map do |part|
        part.merge("value" => json_number(part["value"]), "share" => json_number(part["share"], ratio: true))
      end
    end

    def json_number(value, ratio: false)
      unless self.class.json_numeric?(value)
        raise ArgumentError, "Analysis values must be JSON-safe numbers"
      end
      number = value.is_a?(Integer) ? value : value.to_f
      unless number.finite? && number.abs <= MAX_JSON_NUMBER
        raise ArgumentError, "Analysis values exceed the safe chart numeric range"
      end
      if !ratio && value.is_a?(BigDecimal) && BigDecimal(number.to_s) != value
        raise ArgumentError, "Analysis decimal values cannot be represented safely in a chart"
      end
      number
    end

    # The provider must declare disjoint/exhaustive groups, not merely a measure
    # whose values happen to be positive. Compute the remainder from omitted rows
    # in the same result, never from another query or a frontend palette limit.
    def composition_for(selected, omitted, total)
      return unless @measure["additive"] == true && @measure["partitioned"] == true &&
        @scope["coverage"] == "complete" && total && total > 0 && @rows.all? { |row| row["value"] >= 0 }

      parts = selected.map { |row| row.merge("kind" => "entity") }
      if omitted.any?
        id = "__remainder__"
        id += "_" while @rows.any? { |row| row["id"] == id }
        parts << {"id" => id, "label" => "Others", "kind" => "remainder",
                  "value" => omitted.sum { |row| row["value"] }, "group_count" => omitted.size}
      end
      parts = parts.map { |part| part.merge("share" => part["value"].fdiv(total)) }
      {"denominator" => total, "basis" => "matching_scope", "parts" => parts}
    end

    def choose_view(selected, group_count, composition)
      return [@preference, "user_preference"] if %w[table text].include?(@preference)
      return ["table", "empty_data"] if selected.empty?
      return ["table", "too_many_categories"] if selected.size > 20

      wanted = @preference
      if wanted == "auto"
        wanted = case @task
        when "time_series" then "line"
        when "composition"
          return ["table", "composition_requires_partition"] unless composition
          (composition["parts"].size <= 5) ? "donut" : "bar"
        else "bar"
        end
      end
      if wanted == "line" && @dimension["type"] != "temporal"
        return ["bar", "line_requires_time"]
      end
      if wanted == "pie"
        unless composition && selected.size == group_count
          return ["table", "pie_requires_complete_partition"]
        end
        return ["bar", "too_many_parts"] if selected.size > 5
      end
      if wanted == "donut"
        return ["table", "composition_requires_partition"] unless composition
        return ["bar", "too_many_parts"] if composition["parts"].size > 6
      end
      return ["bar", "composition_bar_preferred"] if @preference == "auto" && @task == "composition" && wanted == "bar"
      [wanted, (@preference == "auto") ? "task_default" : "user_preference"]
    end
  end
end
