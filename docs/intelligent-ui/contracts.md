# Response contracts and selection

The host owns data, permissions and mutations. The model chooses tools and a
bounded composition. The renderer selects the user-facing answer; every tool
call still remains available in diagnostics. These are separate responsibilities.

## Server contracts

`ResponsePolicy` wraps chat tool specifications independently of OpenUI. Read
operations can set `result_role: answer | context`. Returned `response` metadata
is versioned (`version: 1`, `kind: data | mutation`, `role: answer | context | auto`).
Explicit answer roles preserve requests that intentionally combine a list and a
write. Context data never becomes a primary answer or clipboard output.

Built-in `list_records` supports `result_view: count`, querying a bounded ID page
and returning the full matching total as a versioned metric. A table preserves
internal IDs but supplies `visible_fields` for the requested display/export
columns. Scope metadata records actual source and filters, not inferred intent.

`ToolSpec.validator` runs before approval and execution. Built-in record writes
validate supplied choices against authorized grid metadata. Host validation stays
authoritative. Model instructions do not replace these checks.

Successful record writes carry a receipt and optional `record` envelope:

- `version: 1`; `state: saved | unavailable`.
- Ordered `fields` with name, label, value, origin and requested-field marker.
  Decimal values and integers/receipt IDs outside the JavaScript safe range are
  encoded as exact text for display/export, rather than rounded JSON numbers.
  Unsafe native numbers in historical record fields are rejected; already lost
  precision cannot be reconstructed from a parsed numeric snapshot.
- Saved values come from the existing authorized host grid read, by returned ID.
- Failed/unavailable reads preserve write success and submitted values, without
  claiming those values are a saved snapshot. Never retry a write to get a richer
  display. No read access means no post-write read and no saved-field disclosure.

Host tools declare `scope_parameters` for query boundaries. After an empty
analysis, omitting those parameters in a same-turn automatic retry is refused
before querying. Explicit parameter values (including false and zero) remain
valid. State restores across approval continuations and resets on a new user
message. This checks scope completeness; it does not parse natural language or
prove that the model selected every intended filter. Hosts must declare their
scope keys, and query-quality evaluation remains necessary.

## Aggregate provenance and time scope

New analytical values come from authorized server tools, never model-submitted
chart points. `ResponsePolicy` stamps `provenance: {version: 1, kind:
"server_tool", tool: "..."}` with the executing tool name, independently of
OpenUI. This identifies execution origin, not proof of business correctness.
Hosts still own query definitions, permissions and denominator scope. The old
`render_chart` registration and numeric submission API have been removed; stored
chart results can still replay without a requery or provenance upgrade.

New temporal analyses require `scope.temporal`: version 1, Gregorian calendar,
`grain: day | month`, explicit timezone (`date_only` for date columns, IANA zone
for timestamps), `period: {from?, to?}` with inclusive ISO dates,
`completeness: unknown`, and `missing_periods: omit`. This initial contract only
supports observed buckets; zero-fill and certified completeness need a later
explicit provider contract. Fetch coverage remains separate from business
reporting completeness. Partial boundary months retain their actual date filter.
Time-axis IDs are bucket starts intersecting that period. Gaps inside the
observed axis cannot be connected as continuous lines and use a table fallback.

`TemporalScope` supplies bucketing and validation to both generic grid counts and
host aggregate adapters. Timestamp values without UTC offsets fail closed rather
than guessing a display timezone. The generic adapter uses the host timezone;
business-specific calendars/timezone choices belong in host tools. Rails timezone
aliases are normalized to IANA identifiers; dates use proleptic Gregorian rules. Historical
temporal snapshots without this metadata stay readable with a visible limitation;
they are not rewritten to claim a calendar or complete reporting coverage.

## Numeric transport and historical replay

`AnalysisResult` aggregates decimal measures before converting chart values,
totals and shares to JSON numbers. Rails otherwise encodes `BigDecimal` as text,
which is incompatible with the numeric OpenUI contract. Values outside the safe
JavaScript range or decimals that cannot round-trip without losing significant
digits return an error; editable monetary values remain exact strings. Hosts must
supply integer/decimal aggregates when exactness matters: this boundary cannot
recover precision already lost through upstream floating-point arithmetic. SQL
providers must widen operands before multiplication to avoid integer overflow
before SUM; the demo computes revenue in numeric cents before unit conversion.

Browser ingestion and the server-side composition validator share a bounded read
adapter for decimal strings in historical v1 analysis snapshots, including nested
OpenUI sources restored during continuation. It converts only known
analytical number fields, rejects malformed/unsafe values, preserves metadata
and does not rewrite stored messages. Native JSON numbers use the same safe-range
checks; malformed historical parts/fields fail validation without crashing a turn.

## Human-edited approvals

Approval edits are recorded as server-owned approval_decision metadata. Built-in
record tools reject a same-turn update that conflicts with user-edited fields on
the same record, before another approval is issued, including auto mode. Other
fields/records remain available; a new user message starts a fresh intent. Custom
mutating tools need an equivalent resource/field adapter before making the same
guarantee. This boundary contains no business-specific role or customer rules.

## Client selection

The portable package accepts a separate presentation envelope:
`{version: 1, id, kind, role: "answer" | "context", payload}`. Its JSON Schema
validates the envelope shape; a trusted host registry validates each payload and
provides its view and text export together. IDs identify results within a response,
not entities or authorization grants. This envelope is not the Wulin tool's
`response` metadata described above: their version numbers are independent. Wulin
keeps its existing history and selection adapter; receiving hosts map their own
canonical snapshots explicitly instead of inferring kinds from tool names.

`responsePlan` is a pure function with no OpenUI SDK dependency. `planTurn` supplies
the validated composition as an adapter. Entries are answers, layouts, statuses,
errors or diagnostics. UI rendering, notes and export consume this one plan.

Automatic preparation grids are diagnostic when the turn contains a mutation,
editor or analytical answer. Explicitly requested lists remain visible. Errors
remain visible unless a policy retry is already explained by the canonical
answer, or a context-only read was subsequently corrected by the same tool with
all prior arguments preserved and a successful data result. Recovered attempts
remain in the execution trace; failed writes and unresolved reads stay visible. Invalid layouts never take ownership of the original results.

Legacy receipts can show confirmed arguments as `state: submitted`, explicitly
labelled as historical submitted values. Do not query today's record and call it
a historical snapshot, infer missing fields as null, or rewrite stored notes.
The original trace remains inspectable, while copy uses selected canonical data.

## Extension and acceptance

Receiving projects provide host tool schemas, choice metadata, scope keys and
canonical results. Do not match business names or words in prompts in renderers.
For new result kinds, add validation, rendering and export support together.

Cover mixed reads/writes; preparation grids; exact requested columns; zero counts;
empty scoped results; saved defaults versus submitted values; denied/failed reads;
invalid choices before approval; human-edited approvals; historical replay;
Markdown tables; lazy JSON expansion and keyboard scrolling. Database integration
checks and real-model quality evaluation complement, rather than replace, the
pure protocol/selection tests and fixture-page browser checks.
