# frozen_string_literal: true

module WulinAgent
  # Accumulate SDK argument deltas, but never treat an incomplete tool call as a
  # persisted result or let it take ownership of authoritative source displays.
  class OpenUIStream
    def initialize
      @calls = {}
    end

    def feed(chunk)
      Array(chunk.tool_calls&.to_a).filter_map do |key, call|
        entry = (@calls[key] ||= {arguments: +""})
        entry[:id] ||= call.id
        entry[:name] ||= call.name
        next unless call.arguments.is_a?(String)
        next if entry[:arguments].bytesize + call.arguments.bytesize > 24_000

        entry[:arguments] << call.arguments
        next unless entry[:id] && entry[:name] == "present_openui"
        match = entry[:arguments].match(/"ui"\s*:\s*("(?:[^"\\]|\\.)*)/m)
        next unless match

        begin
          ui = JSON.parse(match[1] + '"')
          next if ui == entry[:last_ui]
          entry[:last_ui] = ui
          {id: entry[:id], ui: ui}
        rescue JSON::ParserError
          nil # An unfinished escape is normal; wait for its next delta.
        end
      end
    end
  end
end
