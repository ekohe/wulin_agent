# frozen_string_literal: true

module WulinAgent
  # Presentation metadata only. The tool and host controller remain responsible
  # for authorization and validation when the edited parameters are executed.
  class ApprovalForm
    COLUMN_TYPES = {
      "string" => "string", "text" => "string", "integer" => "integer",
      "float" => "number", "decimal" => "number", "boolean" => "boolean",
      "date" => "string", "datetime" => "string"
    }.freeze

    def self.build(spec, params, user:)
      schema = (spec.params_schema || {}).deep_stringify_keys
      schema["type"] = "object"
      if %w[create_record update_record destroy_record].include?(spec.name)
        # Keep record identity visible but outside the editable field set.
        %w[controller id].each do |key|
          schema.dig("properties", key)&.merge!("readOnly" => true, "title" => ((key == "controller") ? "Resource" : "Record ID"))
        end
      end
      if %w[create_record update_record].include?(spec.name)
        grid = Catalog.find(params["controller"].to_s)
        if grid && GridAccess.authorized?(user, grid, spec.operation)
          properties = grid.columns.each_with_object({}) do |column, fields|
            next if column.formable == false || (spec.operation == "update" && column.editable == false)
            type = COLUMN_TYPES[column.sql_type.to_s]
            next unless type

            field = {"type" => type, "title" => column.label.to_s}
            field["format"] = "date" if column.sql_type.to_s == "date"
            field["format"] = "date-time" if column.sql_type.to_s == "datetime"
            choices = column.choices
            if choices.is_a?(Array) && choices.all? { |value| value.is_a?(String) || value.is_a?(Numeric) || value == true || value == false }
              field["enum"] = choices
            end
            fields[column.name.to_s] = field
          end
          # Only edit proposed fields; adding unrelated optional fields could
          # turn an update into an unintended write.
          selected = properties.select { |name, _| (params["attributes"] || {}).key?(name) }
          schema["properties"]["attributes"] = {"type" => "object", "properties" => selected, "x-field-order" => selected.keys}
        end
      end
      {"version" => 1, "schema" => schema}
    end
  end
end
