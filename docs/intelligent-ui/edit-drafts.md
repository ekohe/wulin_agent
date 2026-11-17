# Durable edit drafts

Durable drafts provide a host-owned review and submission lifecycle. OpenUI can
compose the editor, while authorization, revisions and writes remain in the draft
service and host adapter. The dummy host supplies an illustrative customer adapter;
the core has no customer tables, business fields, currencies or status rules.

## User workflow

1. A host `prepare_*` tool resolves a permitted target and proposes only fields
   requested by the user. Preparing creates draft metadata, not a business write.
2. The chat displays typed controls with business labels and units. Users can
   change values and **Save draft**. Saving invalid values is allowed so work can
   be resumed; unsaved local edits are explicitly labelled and are lost on refresh.
3. **Validate and preview** saves a new revision, checks permissions/current record
   version and host rules without a business write, then shows authoritative
   before/after values or field errors. Corrections do not spend an approval token.
4. **Confirm changes** submits only the validated revision. Local edits disable
   confirmation until saved and validated again. The backend ignores arbitrary
   commit values and rechecks the saved values, permissions and record version
   inside the host lock before writing.
5. Confirmation persists a terminal result. Retrying a successful confirmation
   returns that result without invoking the host write a second time. Cancellation
   and expiration never update the business record.

This interaction is separate from one-shot `ApprovalGrant` and independent input
collection. Existing CRUD approvals retain their behavior. Confirming a form is
an explicit user action; there is no agent-callable draft commit tool.

## Core contract

Migration `20261105120000_create_agent_edit_drafts.rb` adds `agent_edit_drafts`.
It stores an opaque public UUID, owner, provider key, immutable target/snapshot,
versioned form schema, base/proposed values, revision, validated revision, field
errors, preview changes, expiry and terminal result. `preview_changes` deliberately
avoids Active Record's reserved method name `changes`.

`EditDrafts.prepare(adapter:, target:, values:, user:)` constructs a durable
`display: edit_draft, version: 1` tool result. Its public payload contains the
form and interaction state, not a writable target identity. The renderer fetches
current state before enabling actions, including when a conversation is replayed.
Tool-result persistence/streaming needs no new transport. The Runner also resolves
current owned state when replaying a draft into subsequent model context, so a
committed form is not described as its original unsubmitted proposal.

HTTP endpoints use the signed-in host user, existing CSRF protection and owner
scoping:

- `GET /wulin_agent/edit_drafts/:public_id`
- `PATCH /wulin_agent/edit_drafts/:public_id` with `draft_action` (`save`, `validate`,
  `commit`, `cancel`), integer `revision`, and `values` for save/validate.

Values must contain exactly the originally proposed keys. Draft revisions detect
another browser tab's edits. Validation errors return normal draft state with
`field_errors`; malformed input returns 422, stale/terminal state returns 409,
revoked authorization returns 403 and unavailable provider returns 503. Foreign
owners cannot read/change a draft through either HTTP or the service API.
The default expiry is one day; committed results remain readable after expiry.
No draft retention cleanup job is introduced in this iteration.

## Host adapter seam

Register a provider under `config.edit_draft_adapters["provider_name"]`. A class
or lazy resolver `-> { MyHostAdapter }` is accepted; the latter supports Rails
reloads. `config.edit_draft_class` allows a host model subclass/scoping policy.
Register the natural-language prepare tool through existing `extra_tool_builders`.

A provider implements:

- `prepare(target:, values:, user:)`: authorize the target and requested field set;
  capture a consistent snapshot. Return `title`, `snapshot`, `base_values`,
  proposed `values`, and `{version: 1, schema: ...}` under `form`.
- `authorize!(target:, user:)`: check current operation, field/tenant/row access.
  Never rely only on tool discovery or draft ownership. Raise `EditDrafts::Forbidden`
  (or the existing `GridAccess::Error`) when unavailable to the actor.
- `with_target(target:, user:) { |record| ... }`: reauthorize and acquire the host
  record lock. The demo uses scoped lookup and Active Record `with_lock`.
- `review(record:, values:, snapshot:)`: compare the record version and validate
  without persistence or external side effects. Return `{errors: {field: [text]},
  changes: [{field:, label:, before:, after:}]}` from actual values. Raise
  `EditDrafts::Conflict` when a stale record requires a new draft.
- `commit(record:, values:)`: persist the reviewed values and return a small result.
  The service calls this only inside the target/draft transaction and after a
  second review. Host field authorization and validation must apply here too.

The current transaction guarantee requires the draft and business records to use
one Active Record database connection. Remote APIs, cross-database writes and
external callbacks require host idempotency/outbox semantics; they are not covered
by this local transaction implementation. Do not claim generic distributed
exactly-once submission. Validation callbacks must not write or send messages.
A stale record is never automatically rebased or overwritten: prepare a new draft.

## Typed values and exact money

The shared form supports scalar string/number/integer/boolean, typed enum options,
required/read-only controls and linked client/server field errors. Unsupported
legacy approval shapes still use their JSON fallback. Integer controls reject
unsafe JavaScript integers rather than silently submitting rounded values.

SQL types alone do not define money. `DemoCustomerEdit` describes `credit_limit`
as a CNY decimal string, validates its scale/range, converts to integer cents with
integer arithmetic, and formats the persisted bigint back as a decimal string.
`90071992547409.93` round-trips exactly as `9007199254740993` cents. Payment terms
are integer enum values; region and boolean choices preserve their own types.
The host decides valid fields/units and required/business rules; the core does not
infer them from names such as `_cents`. This does not add universal SQL bigint,
Rails enum, association lookup or currency inference to legacy CRUD approval forms.

## Verification and limitations

Regression tests cover no-write preparation/validation, durable invalid edits,
correction, exact money beyond JavaScript safe integer cents, revision conflicts,
stale records, owner isolation, revoked permission, expiry/cancellation, duplicate
confirmation, rule changes before commit, atomic rollback and fresh model-context
replay. React checks cover typed errors, confirmation gating and fallback states.
Browser acceptance should include edit/save/reload, validation failure/correction,
review/confirm, cancellation and a follow-up question about the final record.

The live form and stored terminal result are authoritative. Model prose may repeat
proposed values and become stale after editing; keep it supplementary rather than
replacing current draft state. Restart Rails after changes to eagerly required
`lib` modules and rebuild host assets after renderer changes.

Independent input collection, association lookup and remote submission need
separate host adapters. See [reuse and remaining work](reuse.md#next-steps).
