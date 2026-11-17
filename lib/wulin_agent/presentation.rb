# frozen_string_literal: true

module WulinAgent
  # Per-turn presentation state. Host tools still own authorization and data.
  class Presentation
    attr_reader :sources, :state

    def initialize
      @sources = {}
      @state = {}
    end

    def tools(specs)
      specs.map do |spec|
        original = spec.callable
        spec.dup.tap do |copy|
          copy.callable = ->(params, actor) do
            key = [spec.name, params.deep_dup]
            cached = state.fetch(:draft_results, {})[key]
            if cached
              cached.deep_dup
            else
              result = register(original.call(params, actor), id: @call_id&.call)
              (state[:draft_results] ||= {})[key] = result.deep_dup if result.is_a?(Hash) && result["display"] == "edit_draft"
              result
            end
          end
        end
      end + OpenUITools.build(sources: sources, state: state)
    end

    def call_id(&block)
      @call_id = block
    end

    def register(result, id:)
      return result unless result.is_a?(Hash) && OpenUITools::SOURCE_DISPLAYS.include?(result["display"]) && id

      result = result.merge("ui_ref" => id)
      sources[id] = result.deep_dup
      result
    end

    def restore(history)
      history.reverse_each do |message|
        next unless message[:role].to_s == "assistant"
        Array(message.dig(:metadata, "tool_results")).each do |entry|
          register(entry["result"], id: entry["id"])
        end
        break
      end
    end
  end
end
