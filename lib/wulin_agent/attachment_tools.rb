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

    # A wrong or unreadable id answers with what can be read, or that nothing
    # can, so the model does not go on guessing.
    def self.read(conversation, params, user)
      readable = conversation.messages.where(role: "user").order(:id).select do |message|
        archive_id = message.metadata["archive_id"]
        archive_id.present? && ArchiveService.available?(archive_id: archive_id, user: user)
      end
      if readable.empty?
        return {"error" => "No file attached in this conversation can be read now (files are kept " \
                           "#{ArchiveService::TTL.inspect}). Do not call read_attachment again; ask the user to attach the file again."}
      end

      message = readable.find { |row| row.id == params["message_id"].to_i }
      unless message
        listed = readable.map { |row| "#{row.metadata["archive_filename"]} (message_id: #{row.id})" }.join(", ")
        return {"error" => "No readable file on message #{params["message_id"]}. Readable: #{listed}."}
      end

      text = ArchiveService.build_context(archive_id: message.metadata["archive_id"], user: user)["text"].to_s
      offset = params["offset"].to_i.clamp(0, text.size)
      part = text[offset, PART_CHARS]
      next_offset = offset + part.size
      {"file" => message.metadata["archive_filename"], "total_chars" => text.size, "offset" => offset,
       "next_offset" => (next_offset < text.size) ? next_offset : nil, "text" => part}
    end
  end
end
