# frozen_string_literal: true

module WulinAgent
  # Durable interaction state, separate from approval grants. Host adapters own
  # scoped record access, validation without writes and transactional persistence.
  module EditDrafts
    TTL = 1.day
    class Conflict < StandardError; end
    class Invalid < StandardError; end
    class Unavailable < StandardError; end
    class Forbidden < StandardError; end

    def self.prepare(adapter:, target:, values:, user:)
      provider = provider_for(adapter)
      prepared = provider.prepare(target: target, values: values, user: user).deep_stringify_keys
      draft = draft_class.create!(public_id: SecureRandom.uuid, user_id: user.id, adapter: adapter,
        target: target, title: prepared.fetch("title"), snapshot: prepared.fetch("snapshot"),
        form: prepared.fetch("form"), base_values: prepared.fetch("base_values"),
        values: prepared.fetch("values"), expires_at: TTL.from_now)
      payload(draft)
    end

    def self.find(id, user:)
      draft_class.for_user(user.id).find_by!(public_id: id)
    end

    # Stored chat messages contain the original proposal. Subsequent model turns
    # must see saved/committed state, rather than narrating that stale snapshot.
    def self.current_result(result, user:)
      read(find(result["id"], user: user), user: user)
    rescue ActiveRecord::RecordNotFound, GridAccess::Error, Forbidden, Unavailable
      {"display" => "edit_draft", "id" => result["id"], "status" => "unavailable",
       "error" => "This edit draft is no longer available to this user. Do not rely on its original proposal."}
    end

    def self.read(draft, user:)
      authorize_owner!(draft, user)
      provider_for(draft.adapter).authorize!(target: draft.target, user: user)
      draft.with_lock do
        expire!(draft)
        payload(draft)
      end
    end

    def self.change(draft, action:, revision:, user:, values: nil)
      authorize_owner!(draft, user)
      provider = provider_for(draft.adapter)
      provider.authorize!(target: draft.target, user: user)
      draft.with_lock do
        expire!(draft)
        # A lost successful response may be retried without a second host write.
        return payload(draft) if action == "commit" && draft.status == "committed"
        return payload(draft) if action == "cancel" && draft.status == "cancelled"
        raise Conflict, "This draft is #{draft.status}." if %w[committed cancelled expired].include?(draft.status)
        raise Conflict, "The draft changed in another view. Reload it before editing." unless revision.is_a?(Integer) && revision == draft.revision

        case action
        when "save", "validate"
          raise Invalid, "Draft values must be an object with exactly the proposed fields." unless values.is_a?(Hash) && values.keys.sort == draft.base_values.keys.sort
          draft.assign_attributes(values: values, revision: draft.revision + 1,
            validated_revision: nil, status: "draft", field_errors: {}, preview_changes: [])
          if action == "validate"
            provider.with_target(target: draft.target, user: user) do |record|
              review = provider.review(record: record, values: draft.values, snapshot: draft.snapshot).deep_stringify_keys
              draft.field_errors = review.fetch("errors")
              draft.preview_changes = review.fetch("changes")
              if draft.field_errors.empty?
                draft.status = "validated"
                draft.validated_revision = draft.revision
              end
            end
          end
          draft.save!
        when "commit"
          raise Conflict, "Validate this revision before confirming." unless draft.status == "validated" && draft.validated_revision == draft.revision
          provider.with_target(target: draft.target, user: user) do |record|
            review = provider.review(record: record, values: draft.values, snapshot: draft.snapshot).deep_stringify_keys
            # Recheck validation and record version inside the host lock. Persist
            # recoverable errors rather than spending a one-shot approval token.
            if review.fetch("errors").any?
              draft.update!(status: "draft", validated_revision: nil, field_errors: review["errors"], preview_changes: [])
            else
              result = provider.commit(record: record, values: draft.values)
              draft.update!(status: "committed", result: result)
            end
          end
        when "cancel"
          draft.update!(status: "cancelled", validated_revision: nil)
        else
          raise Invalid, "Unsupported draft action."
        end
        payload(draft)
      end
    end

    def self.payload(draft)
      {"display" => "edit_draft", "version" => 1, "id" => draft.public_id,
       "title" => draft.title, "status" => draft.status, "revision" => draft.revision,
       "validated_revision" => draft.validated_revision, "expires_at" => draft.expires_at.iso8601,
       "form" => draft.form, "values" => draft.values, "base_values" => draft.base_values,
       "field_errors" => draft.field_errors, "changes" => draft.preview_changes, "result" => draft.result}
    end

    def self.provider_for(name)
      provider = WulinAgent.config.edit_draft_adapters.fetch(name.to_s) { raise Unavailable, "This edit capability is no longer available." }
      provider.is_a?(Proc) ? provider.call : provider
    end

    def self.draft_class
      WulinAgent.config.edit_draft_class.constantize
    end

    def self.expire!(draft)
      draft.update!(status: "expired", validated_revision: nil) if draft.expires_at <= Time.current && %w[draft validated].include?(draft.status)
    end

    def self.authorize_owner!(draft, user)
      raise ActiveRecord::RecordNotFound unless draft_class.for_user(user.id).where(id: draft.id).exists?
    end
    private_class_method :expire!, :authorize_owner!
  end
end
