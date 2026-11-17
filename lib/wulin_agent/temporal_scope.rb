# frozen_string_literal: true

module WulinAgent
  # Calendar semantics belong to the provider, independent of chart selection.
  # Absence of an observed bucket is never evidence of a zero measurement.
  module TemporalScope
    GRAINS = %w[day month].freeze

    def self.date(value)
      raise ArgumentError, "Temporal dates must use YYYY-MM-DD" unless value.is_a?(String) && value.match?(/\A\d{4}-\d{2}-\d{2}\z/)
      Date.iso8601(value, Date::GREGORIAN)
    end

    def self.month_start(date)
      Date.new(date.year, date.month, 1, Date::GREGORIAN)
    end

    def self.bucket(value, grain:, timezone:)
      raise ArgumentError, "Unsupported time grain" unless GRAINS.include?(grain)
      date = if timezone == "date_only"
        raise ArgumentError, "Date-only buckets cannot contain a timestamp" if value.is_a?(DateTime)
        self.date(value.is_a?(Date) ? value.iso8601 : value)
      else
        zone = Time.find_zone!(timezone)
        raise ArgumentError, "Timestamp buckets cannot infer a time from a date" if value.is_a?(Date) && !value.is_a?(DateTime)
        if value.is_a?(String) && !value.match?(/(?:Z|[+-]\d{2}:?\d{2})\z/)
          raise ArgumentError, "Timestamp buckets need an explicit UTC offset"
        end
        time = (value.respond_to?(:in_time_zone) && !value.is_a?(String)) ? value : Time.iso8601(value.to_s)
        time.in_time_zone(zone).to_date
      end
      ((grain == "month") ? month_start(date) : date).iso8601
    end

    def self.build(grain:, timezone:, from: nil, to: nil)
      value = {"version" => 1, "calendar" => "gregorian", "grain" => grain,
               "timezone" => (timezone == "date_only") ? timezone : Time.find_zone!(timezone).tzinfo.name,
               "completeness" => "unknown", "missing_periods" => "omit",
               "period" => {"from" => from&.iso8601, "to" => to&.iso8601}.compact}
      validate!(value)
      value
    end

    def self.validate!(value, rows: [])
      unless value.is_a?(Hash) && value["version"] == 1 && value["calendar"] == "gregorian" &&
          GRAINS.include?(value["grain"]) && value["completeness"] == "unknown" && value["missing_periods"] == "omit"
        raise ArgumentError, "Time series needs a supported temporal scope; only observed buckets are supported"
      end
      zone = value["timezone"]
      raise ArgumentError, "Time series needs an explicit timezone" unless zone.is_a?(String)
      unless zone == "date_only"
        begin
          TZInfo::Timezone.get(zone)
        rescue TZInfo::InvalidTimezoneIdentifier
          raise ArgumentError, "Time series needs an IANA timezone"
        end
      end
      period = value["period"]
      raise ArgumentError, "Time series needs an explicit period object" unless period.is_a?(Hash) && (period.keys - %w[from to]).empty?
      period.each_value { |item| date(item) }
      from, to = period.values_at("from", "to").map { |item| date(item) if item }
      raise ArgumentError, "Temporal period is reversed" if from && to && from > to
      raise ArgumentError, "Temporal rows must be objects" unless rows.is_a?(Array) && rows.all? { |row| row.is_a?(Hash) }
      rows.each do |row|
        start = date(row.fetch("id"))
        raise ArgumentError, "Temporal IDs must be bucket starts" unless bucket(start, grain: value["grain"], timezone: "date_only") == row["id"]
        finish = (value["grain"] == "month") ? start.next_month.prev_day : start
        raise ArgumentError, "Temporal bucket is outside the requested period" if (from && finish < from) || (to && start > to)
      end
      value
    end

    def self.warnings(value)
      notes = ["Only observed #{value.fetch("grain")} buckets are shown. Missing periods are not zero; reporting completeness is unknown."]
      from, to = value.fetch("period").values_at("from", "to").map { |item| date(item) if item }
      if value["grain"] == "month" && ((from && from != month_start(from)) || (to && to != month_start(to).next_month.prev_day))
        notes << "Boundary months cover only the requested dates, not the entire calendar month."
      end
      notes
    end

    def self.contiguous?(rows, grain:)
      rows.map { |row| date(row.fetch("id")) }.sort.each_cons(2).all? do |left, right|
        right == ((grain == "month") ? left.next_month : left.next_day)
      end
    end

    def self.apply(result)
      dataset = result.fetch("dataset")
      raise ArgumentError, "Analysis dataset must be an object" unless dataset.is_a?(Hash)
      temporal = dataset.dig("dimension", "type") == "temporal"
      return result unless temporal || result.dig("presentation", "task") == "time_series"
      raise ArgumentError, "Time series needs a temporal dimension" unless temporal

      scope = validate!(dataset.dig("scope", "temporal"), rows: dataset.fetch("rows"))
      result["warnings"] = (Array(result["warnings"]) + warnings(scope)).uniq
      if result.dig("presentation", "type") == "line"
        reason = if dataset.fetch("rows").length < 2
          "insufficient_time_points"
        elsif !contiguous?(dataset.fetch("rows"), grain: scope.fetch("grain"))
          "missing_periods"
        end
        result["presentation"] = result.fetch("presentation").merge("type" => "table", "reason" => reason) if reason
      end
      result
    end
  end
end
