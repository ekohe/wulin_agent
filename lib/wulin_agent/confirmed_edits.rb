# frozen_string_literal: true

module WulinAgent
  # A turn-local boundary for the built-in record tools. New user messages start
  # a new intent; approval continuations restore server-recorded decisions.
  class ConfirmedEdits
    def initialize(history = [])
      @decisions = []
      start = history.rindex { |message| message[:role].to_s == "user" } || 0
      history.drop(start).each do |message|
        Array(message.dig(:metadata, "tool_results")).each do |entry|
          next unless %w[create_record update_record].include?(entry["name"]) && entry.dig("result", "success") == true

          decision = entry.dig("result", "approval_decision")
          @decisions << decision if decision.is_a?(Hash) && decision["source"] == "user"
        end
      end
    end

    def record(tool, proposed, confirmed, result)
      return result unless %w[create_record update_record].include?(tool)
      return result unless result.is_a?(Hash) && result["success"] == true && !result["error"]

      before = proposed.fetch("attributes", {})
      after = confirmed.fetch("attributes", {})
      changed = (before.keys | after.keys).select { |field| before[field] != after[field] || before.key?(field) != after.key?(field) }
      return result if changed.empty?

      decision = {"source" => "user", "controller" => confirmed["controller"],
                  "record_id" => result.dig("receipt", "id") || confirmed["id"],
                  "confirmed_arguments" => confirmed.deep_dup,
                  "protected_values" => after.slice(*changed).deep_dup, "removed_fields" => changed - after.keys}
      return result if decision["record_id"].nil?

      @decisions << decision
      result.merge("approval_decision" => decision)
    end

    def check(spec, arguments)
      return unless spec.name == "update_record"

      params = arguments.deep_stringify_keys
      considered = []
      @decisions.reverse_each do |decision|
        next unless decision["controller"] == params["controller"] && decision["record_id"].to_s == params["id"].to_s

        attributes = params["attributes"] || {}
        protected_fields = decision.fetch("protected_values", {}).keys | decision.fetch("removed_fields", [])
        conflicts = (attributes.keys - considered).select do |field|
          decision.fetch("removed_fields", []).include?(field) ||
            decision.fetch("protected_values", {}).key?(field) && decision["protected_values"][field] != attributes[field]
        end
        considered |= protected_fields
        next if conflicts.empty?

        return {"error" => "These fields were edited and confirmed by the user in this turn: #{conflicts.join(", ")}. " \
                           "Do not restore the original proposal. Report the confirmed result and wait for a new user request.",
                "code" => "confirmed_edit_conflict"}
      end
      nil
    end
  end
end
