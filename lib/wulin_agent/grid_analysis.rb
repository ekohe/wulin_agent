# frozen_string_literal: true

module WulinAgent
  # Bounded deterministic counts through the same controller and permissions as
  # list_records. Business metrics and joins belong to host tools, not this class.
  class GridAnalysis
    PAGE_SIZE = 250
    MAX_RECORDS = 5000

    def self.call(params, user)
      new(params.deep_stringify_keys, user).call
    rescue ArgumentError, TypeError, GridAccess::Error => e
      {"error" => e.message}
    end

    def initialize(params, user)
      @params, @user = params, user
    end

    def call
      @grid = GridAccess.find_grid!(@params.fetch("controller", ""))
      GridAccess.authorize!(@user, @grid, "index")
      @group = @params["group_by"].to_s
      @column = @grid.columns.find { |column| column.name.to_s == @group }
      raise ArgumentError, "group_by must be a visible grid column" unless @column
      @task = @params.fetch("task", "comparison")
      raise ArgumentError, "Unsupported analysis task" unless AnalysisResult::TASKS.include?(@task)
      if @task == "time_series" && !%w[date datetime timestamp].include?(@column.sql_type.to_s)
        raise ArgumentError, "time_series needs a date/datetime column"
      end
      @bucket = @params.fetch("time_bucket", "day")
      @timezone = (@column.sql_type.to_s == "date") ? "date_only" : Time.zone.tzinfo.name
      raise ArgumentError, "time_bucket must be day or month" unless %w[day month].include?(@bucket)
      limit = @params.fetch("limit", 10)
      raise ArgumentError, "limit must be between 1 and 20" unless limit.is_a?(Integer) && limit.between?(1, 20)
      ActiveRecord::Base.connection_pool.with_connection do |connection|
        AnalysisSnapshot.read(connection) { |consistency| analyze(consistency) }
      end
    end

    private

    def analyze(consistency)
      records = fetch_records
      temporal = @task == "time_series"
      missing = 0
      counts = {}
      records.each do |row|
        value = row[@group]
        if value.nil? || value == ""
          missing += 1
          next if temporal
          value = nil
        end
        raise ArgumentError, "Grouping needs scalar values" if value.is_a?(Array) || value.is_a?(Hash)
        value = time_value(value) if temporal
        key = value.to_json
        counts[key] ||= {id: temporal ? value : key, label: (value.nil? || value == "") ? "(Not set)" : value.to_s, value: 0}
        counts[key][:value] += 1
      end
      source = @grid.controller
      filters = @params["filters"] || []
      filter_note = filters.empty? ? "No filters." : "Filters: #{filters.map { |filter| filter.slice("column", "operator", "value", "value_from", "value_to").values.join(" ") }.join("; ")}."
      missing_note = if missing > 0
        temporal ? " #{missing} records without a date omitted." : " #{missing} records with missing/empty values included as (Not set)."
      end
      AnalysisResult.build(
        title: "#{@column.label.presence || @group.humanize} — record count",
        rows: counts.values,
        dimension: {name: @group, label: @column.label.presence || @group.humanize, type: temporal ? "temporal" : "nominal"},
        measure: {name: "record_count", label: "Records", unit: "count", precision: 0, additive: true, partitioned: true},
        scope: {source: source, source_label: source.humanize, coverage: "complete", consistency: consistency,
                matched_records: records.size, missing_dimension: missing, filters: filters,
                temporal: temporal ? TemporalScope.build(grain: @bucket, timezone: @timezone) : nil, as_of: Time.current.iso8601,
                description: "#{records.size} accessible records. #{filter_note}#{missing_note}"},
        task: @task, presentation: @params.fetch("presentation", "auto"), limit: @params.fetch("limit", 10),
        order: @params.fetch("order", "highest")
      )
    end

    def time_value(value)
      TemporalScope.bucket(value, grain: @bucket, timezone: @timezone)
    end

    def fetch_records
      tool = MetaGridTools.build.find { |spec| spec.name == "list_records" }
      records, ids = [], Set.new
      total = nil
      loop do
        payload = tool.execute({"controller" => @grid.controller, "fields" => [@group],
                                "text_max_chars" => 0,
                                "filters" => @params["filters"], "offset" => records.size, "count" => PAGE_SIZE,
                                "sort_col" => "id", "sort_dir" => "ASC"}.compact, @user, approval_mode: :auto)
        raise ArgumentError, payload["error"].to_s if payload.is_a?(Hash) && payload["error"]
        raise ArgumentError, "Grid did not return a dataset" unless GridResult.grid_result?(payload)
        if payload["rows"].any? { |row| row.is_a?(Hash) && Array(row["_truncated_columns"]).include?(@group) }
          raise ArgumentError, "Grid returned truncated grouping values; use a host aggregate provider"
        end
        count = payload["total"]
        raise ArgumentError, "Grid did not return a valid total" unless count.is_a?(Integer) && count >= 0
        raise ArgumentError, "Too many records; use a host aggregate provider (limit #{MAX_RECORDS})" if count > MAX_RECORDS
        total ||= count
        raise ArgumentError, "Grid total changed during analysis" unless count == total
        page = GridResult.object_rows(@grid, payload)
        page.each do |row|
          raise ArgumentError, "Grid must return unique record IDs" if row["id"].nil? || !ids.add?(row["id"])
        end
        records.concat(page)
        raise ArgumentError, "Grid pagination is inconsistent" if records.size > total || (page.empty? && records.size < total)
        break if records.size == total
      end
      records
    end
  end
end
