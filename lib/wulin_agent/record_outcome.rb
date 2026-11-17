# frozen_string_literal: true

require "bigdecimal"

module WulinAgent
  # Post-write snapshots use the same authorized grid read as read_record. Failure
  # to read is distinct from failure to write, and must never trigger a retry.
  module RecordOutcome
    module_function

    def attach(result, grid:, operation:, user:, attributes: {}, id: nil)
      return result unless result.is_a?(Hash) && result["success"] == true && !result["error"] && result["errors"].blank?

      identifier = result["id"] || id
      receipt = {"version" => 1, "operation" => operation,
                 "resource" => (grid.screen_name.presence || grid.controller).to_s.humanize, "id" => display_value(identifier)}
      outcome = result.merge("receipt" => receipt)
      return outcome if operation == "destroy" || identifier.nil?

      fields = grid.columns.select { |column| attributes.key?(column.name.to_s) }.map do |column|
        {"name" => column.name.to_s, "label" => column.label.to_s.presence || column.name.to_s.humanize,
         "value" => display_value(attributes[column.name.to_s]), "origin" => "submitted"}
      end
      snapshot = {"version" => 1, "state" => "unavailable", "fields" => fields}
      outcome["record"] = snapshot
      return outcome unless GridAccess.authorized?(user, grid, "read")

      payload = GridDispatcher.call(grid.controller, "index", {"checkbox_record_ids" => identifier.to_s, "count" => 1}, user)
      return outcome unless GridResult.grid_result?(payload) && !payload["error"]

      row = GridResult.object_rows(grid, payload).find { |item| item["id"].to_s == identifier.to_s }
      return outcome unless row && (attributes.keys - row.keys).empty?

      headers = payload["columns"] || GridResult.column_headers(grid)
      snapshot["state"] = "saved"
      snapshot["fields"] = headers.filter_map do |header|
        name = header["name"]
        next if name == "id" || !row.key?(name)

        {"name" => name, "label" => header["label"].presence || name.humanize,
         "value" => display_value(row[name]), "origin" => "saved", "requested" => attributes.key?(name)}
      end
      outcome
    rescue => error
      # The write has already succeeded. Keep its outcome, without leaking SQL
      # or changing success into failure when host serialization is unavailable.
      Rails.logger.warn("[wulin_agent] post-write snapshot unavailable: #{error.class}")
      outcome || result
    end

    # Record values are labels/exports, not chart arithmetic. Keep exact decimal
    # and large integer values as text before the browser can round JSON numbers.
    def display_value(value)
      case value
      when Integer then (value.abs > (2**53) - 1) ? value.to_s : value
      when BigDecimal then value.to_s("F")
      when Array then value.map { |item| display_value(item) }
      when Hash then value.transform_values { |item| display_value(item) }
      else value
      end
    end
  end
end
