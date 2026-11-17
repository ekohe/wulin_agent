# frozen_string_literal: true

module WulinAgent
  module RecordInput
    module_function

    def error(params, user, operation: "create")
      grid = Catalog.find(params["controller"].to_s)
      return unless grid && GridAccess.authorized?(user, grid, operation) && params["attributes"].is_a?(Hash)

      params["attributes"].each do |name, value|
        column = grid.columns.find { |candidate| candidate.name.to_s == name }
        choices = column&.choices
        next unless choices.is_a?(Array) && choices.any? && !value.nil? && !choices.include?(value)

        return "#{column.label.presence || name}: #{value.inspect} is not an available choice. " \
               "Ask the user to choose from #{choices.join(", ")}. No record was changed."
      end
      nil
    end
  end
end
