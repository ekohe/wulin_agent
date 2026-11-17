# frozen_string_literal: true

module WulinAgent
  module GridResult
    module_function

    def wrap(grid, payload)
      return payload unless grid_result?(payload)

      payload.merge("display" => "grid").tap do |merged|
        merged["columns"] ||= column_headers(grid)
      end
    end

    def grid_result?(payload)
      payload.is_a?(Hash) &&
        payload["rows"].is_a?(Array) &&
        payload.key?("total")
    end

    def scope(grid, filters)
      {"source" => grid.controller.to_s, "filters" => Array(filters).map do |filter|
        column = grid.columns.find { |candidate| candidate.name.to_s == filter["column"] }
        column ? filter.merge("label" => column.label.to_s.presence || column.name.to_s.humanize) : filter
      end}
    end

    def column_headers(grid)
      columns = (grid.respond_to?(:grid_class) && grid.grid_class) ? grid.grid_class.columns : grid.columns
      columns.map do |col|
        {
          "name" => col.name.to_s,
          "label" => col.label.presence || col.name.to_s.humanize
        }
      end
    end

    # Only pair arrays with the actual returned/full grid column order. Never
    # guess whether a host removed an ID or projected an undeclared column.
    def object_rows(grid, payload)
      columns = payload["columns"] || column_headers(grid)
      unless columns.is_a?(Array) && columns.all? { |column| column.is_a?(Hash) && column["name"].is_a?(String) }
        raise ArgumentError, "Grid needs explicit named columns"
      end
      names = columns.map { |column| column.fetch("name") }
      raise ArgumentError, "Ambiguous grid columns" if names.uniq.size != names.size

      raise ArgumentError, "Grid needs an array of rows" unless payload["rows"].is_a?(Array)
      payload["rows"].map do |row|
        if row.is_a?(Array) && row.size == names.size
          names.zip(row).to_h
        elsif row.is_a?(Hash) && (names - row.keys).empty?
          row.slice(*names)
        else
          raise ArgumentError, "Grid rows do not match the declared columns"
        end
      end
    end
  end
end
