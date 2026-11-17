# frozen_string_literal: true

module WulinAgent
  # Result semantics are independent of OpenUI. Scope parameters are declared by
  # each host tool; policy never knows business columns, dates or entity names.
  class ResponsePolicy
    ROLE = {type: "string", enum: %w[answer context],
            description: "answer for data the USER asked to see (including explicit mixed read/write requests); context for lookup/validation used to prepare another action. Omit for automatic classification."}.freeze

    def initialize(history = [])
      reset(history)
    end

    def reset(history = [])
      @empty_scopes = {}
      start = history.rindex { |message| message[:role].to_s == "user" } || 0
      @history = history.drop(start)
    end

    def tools(specs)
      specs.map do |spec|
        restore_scope(spec)
        original = spec.callable
        spec.dup.tap do |copy|
          if !spec.mutating && %w[index read analyze].include?(spec.operation.to_s)
            copy.params_schema = (spec.params_schema || {}).merge(properties: (spec.params_schema&.dig(:properties) || {}).merge(result_role: ROLE))
          end
          copy.callable = ->(raw, actor) do
            params = raw.except("result_role")
            previous = @empty_scopes[spec.name]
            if previous && previous.keys.any? { |key| !params.key?(key) || params[key].nil? || (params[key].respond_to?(:empty?) && params[key].empty?) }
              next {"error" => "The requested scope had no matching data. Do not omit its filters to substitute an unrelated result. Answer the empty result; offer a new scope as a follow-up.", "code" => "query_scope_required"}
            end
            result = original.call(params, actor)
            next result unless result.is_a?(Hash)

            if result["display"] == "analysis"
              result = result.deep_dup
              begin
                TemporalScope.apply(result)
                result["provenance"] = {"version" => 1, "kind" => "server_tool", "tool" => spec.name}
              rescue ArgumentError, TypeError, KeyError => e
                next {"error" => e.message, "code" => "invalid_analysis_contract"}
              end
            end

            if result["display"] == "analysis" && result.dig("dataset", "rows") == []
              scope = params.slice(*Array(spec.scope_parameters).map(&:to_s)).compact
              @empty_scopes[spec.name] = scope if scope.any?
            end
            if spec.mutating || %w[grid analysis metric edit_draft].include?(result["display"])
              result = result.merge("response" => {"version" => 1, "kind" => spec.mutating ? "mutation" : "data",
                                                   "role" => %w[answer context].include?(raw["result_role"]) ? raw["result_role"] : "auto"})
            end
            result
          end
        end
      end
    end

    private

    def restore_scope(spec)
      calls = @history.flat_map { |m| Array(m.dig(:metadata, "tool_calls")) }.index_by { |call| call["id"] }
      @history.flat_map { |m| Array(m.dig(:metadata, "tool_results")) }.each do |entry|
        result = entry["result"]
        next unless entry["name"] == spec.name && result.is_a?(Hash) && result["display"] == "analysis" && result.dig("dataset", "rows") == []

        scope = (calls.dig(entry["id"], "arguments") || {}).slice(*Array(spec.scope_parameters).map(&:to_s)).compact
        @empty_scopes[spec.name] = scope if scope.any?
      end
    end
  end
end
