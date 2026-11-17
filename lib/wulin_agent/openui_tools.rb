# frozen_string_literal: true

require "open3"
require "timeout"
require "json"

module WulinAgent
  # Chat-only presentation tools. Sources are actual results captured by the
  # runner, never caller-supplied datasets, URLs, controllers or write parameters.
  module OpenUITools
    ROOT = File.expand_path("openui", __dir__)
    MANIFEST = JSON.parse(File.read(File.join(ROOT, "manifest.json"))).freeze
    LIBRARY_ID = MANIFEST.fetch("library")
    SOURCE_DISPLAYS = MANIFEST.fetch("source_displays").freeze

    def self.build(sources:, state: {})
      [ToolSpec.new(name: "present_openui", controller: :host, operation: "present", mutating: false,
        description: "Compose the final visible response from trusted analysis/edit-draft sources. The host defers their display until composition ends. " \
          "Pass their exact ui_ref strings in references. The UI argument alone follows this specification; normal chat text does not. " \
          "Call only when a tool returned ui_ref. Without a source reference, use the existing receipt/grid or Markdown; never compose an unbound success claim. " \
          "Use one composition per answer. After success, stop calling tools and acknowledge briefly.\n\n#{File.read(File.join(ROOT, "prompt.txt"))}",
        params_schema: {properties: {
          ui: {type: "string", description: "OpenUI Lang program with a Stack root, using only the registered components."},
          references: {type: "array", items: {type: "string"}, description: "ui_ref values returned by tools in this answer; never record IDs or arbitrary data."}
        }, required: %w[ui references]}, callable: ->(params, _user) {
          if state[:completed] || state.fetch(:attempts, 0) >= 2
            {"status" => "presentation_finished", "instruction" => "Finish in plain text. The previous composition or original result displays remain available; do not retry presentation."}
          else
            state[:attempts] = state.fetch(:attempts, 0) + 1
            result = present(params, sources)
            state[:completed] = true if result["display"] == "openui"
            result
          end
        })]
    end

    def self.present(params, sources)
      ui, refs = params.values_at("ui", "references")
      unless ui.is_a?(String) && ui.bytesize <= 16_000 && refs.is_a?(Array) && refs.size.between?(1, 8) && refs.all? { |id| id.is_a?(String) } && refs.uniq == refs
        return {"error" => "UI needs at most 16000 bytes and one to eight unique result references."}
      end
      return {"error" => "Unknown result reference. Use ui_ref from a successful tool in this answer."} unless (refs - sources.keys).empty?

      bindings = sources.slice(*refs)
      validation = validate(ui, bindings)
      return {"error" => "Invalid OpenUI: #{Array(validation["errors"]).join("; ")}. Correct the UI without re-querying the data."} unless validation["valid"]

      {"display" => "openui", "version" => 1, "library" => LIBRARY_ID,
       "runtime_version" => MANIFEST.fetch("runtime_version"), "ui" => ui, "sources" => bindings}
    rescue SystemCallError, Timeout::Error, JSON::ParserError => e
      {"error" => "OpenUI validation is unavailable (#{e.class.name}). Keep the original result display."}
    end

    def self.validate(ui, sources)
      output = nil
      Open3.popen3({"OPENUI_TELEMETRY_DISABLED" => "1"}, "node", "--max-old-space-size=96", File.join(ROOT, "validator.cjs")) do |stdin, stdout, stderr, thread|
        Timeout.timeout(5) do
          stdin.write({ui: ui, sources: sources}.to_json)
          stdin.close
          output = stdout.read
          stderr.read
          thread.value
        end
      rescue Timeout::Error
        Process.kill("KILL", thread.pid)
        raise
      end
      JSON.parse(output)
    end
  end
end
