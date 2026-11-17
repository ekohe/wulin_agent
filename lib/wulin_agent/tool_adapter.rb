# frozen_string_literal: true

require "ruby_llm"

module WulinAgent
  class ToolAdapter
    def self.build(tool_specs, user:, approval_mode: :confirm_writes, execution_guard: nil)
      tool_specs.map { |spec| wrap(spec, user: user, approval_mode: approval_mode, execution_guard: execution_guard) }
    end

    def self.wrap(tool_spec, user:, approval_mode:, execution_guard:)
      schema = normalize_schema(tool_spec.params_schema)
      klass = Class.new(RubyLLM::Tool) do
        description tool_spec.description
        parameters type: "object",
          properties: schema[:properties],
          required: schema[:required]

        # nil waits for a person; Runner then issues an ApprovalGrant. true runs
        # the call now, and execute returns the schema/policy error instead of pausing
        # on a call that would change nothing.
        if Approvals.needs_approval?(tool_spec, mode: approval_mode)
          requires_approval do |tool_call|
            arguments = tool_call.arguments.to_h
            (execution_guard&.call(tool_spec, arguments) || tool_spec.input_error(arguments, user)) ? true : nil
          end
        end

        define_method(:name) { tool_spec.name }

        define_method(:execute) do |**kwargs|
          refusal = execution_guard&.call(tool_spec, kwargs.stringify_keys)
          ToolAdapter.canonical(refusal || tool_spec.execute(kwargs.stringify_keys, user, approval_mode: approval_mode, approved: false))
        end
      end
      klass.instance_variable_set(:@tool_name, tool_spec.name)

      klass.new
    end

    # A result as jsonb will return it (shorter keys first, 1.0e+16 as an
    # integer), so the stored turn replays the bytes the model was sent.
    # RubyLLM::ToolCall orders arguments the same way.
    def self.canonical(value)
      case value
      when Float then (value.finite? && value == value.to_i && value.to_json.include?("e")) ? value.to_i : value
      when Hash
        sorted = value.sort_by { |key, _| [key.to_s.bytesize, key.to_s] }.map { |key, item| [key, canonical(item)] }
        value.dup.clear.merge!(sorted.to_h)
      when Array then value.map { |item| canonical(item) }
      else value
      end
    end

    def self.normalize_schema(params_schema)
      return {properties: {}, required: []} if params_schema.nil? || params_schema.empty?

      {
        properties: params_schema[:properties] || {},
        required: params_schema[:required] || []
      }
    end

    private_class_method :wrap, :normalize_schema
  end
end
