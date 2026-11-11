# frozen_string_literal: true

module WulinAgent
  # Reads back a summarized attachment: this conversation's only, and only
  # while its archive is kept (ArchiveService::TTL).
  class AttachmentTools
    # One part of a file per call, so reading one back does not fill the context.
    PART_CHARS = 20_000

    def self.build(conversation)
      [
        ToolSpec.new(
          name: "read_attachment",
          controller: nil,
          operation: "read",
          description: "Read the text of a file the user attached earlier in this conversation, " \
                        "one part at a time. Use it when the summary of earlier messages lists an attachment " \
                        "whose content you need.",
          mutating: false,
          permission: nil,
          params_schema: {
            properties: {
              message_id: {type: "integer", description: "The message the file was attached to, as the summary lists it"},
              offset: {type: "integer", description: "Character to start from; the previous part's next_offset"}
            },
            required: ["message_id"]
          },
          callable: ->(params, user) { read(conversation, params, user) }
        )
      ]
    end

    def self.read(conversation, params, user)
      message = conversation.messages.find_by(id: params["message_id"], role: "user")
      archive_id = message&.metadata&.dig("archive_id")
      return {"error" => "No attachment on message #{params["message_id"]} in this conversation."} if archive_id.blank?

      context = ArchiveService.build_context(archive_id: archive_id, user: user)
      if context["error"]
        return {"error" => "The attachment is no longer available (files are kept #{ArchiveService::TTL.inspect}). " \
                           "Ask the user to attach it again."}
      end

      text = context["text"]
      offset = params["offset"].to_i.clamp(0, text.size)
      part = text[offset, PART_CHARS]
      next_offset = offset + part.size
      {"file" => message.metadata["archive_filename"], "total_chars" => text.size, "offset" => offset,
       "next_offset" => (next_offset < text.size) ? next_offset : nil, "text" => part}
    end
  end
end
