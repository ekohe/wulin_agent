# Minimum chat delivery contract

Status: implementation boundary for chat delivery. The canonical result package
is the baseline; optional A2UI adoption has its own feasibility gate. An SDK
packaging failure must not block a protocol-independent starter, and a starter
candidate must not be mistaken for an accepted chat-building skill.

## Product and ownership

Nexus builds or integrates a host chat application. Generated applications need
not import Nexus internals or use Nexus as their production conversation server.
Select one mode before generating files:

| Mode | Reuse | Deliver |
| --- | --- | --- |
| Enhance | Existing conversation, transport and storage | Result/UI adapter only |
| Embed | Existing application, auth and business APIs | Chat entry, conversation adapter and result UI |
| Create | Selected starter profile | Runnable chat, runtime adapter, message store, result UI and verification commands |

The skill supplies decisions and acceptance guidance; templates supply minimal
composition/configuration; versioned packages supply maintained runtime code.
Do not copy chart, form or approval implementations into generated projects.

| Boundary | Responsibility |
| --- | --- |
| Host | Identity, scope, queries, exact aggregation, provider/model configuration, conversation persistence, actions, approval, revisions and writes |
| Conversation adapter | Ordered delivery, turn/part identity, cancellation, errors and recovery using the host's transport |
| Canonical results | Versioned immutable facts, source/scope, answer/context roles and export |
| UI protocol adapter | Validated surface/component bindings to captured results, renderer events and supported protocol versions |
| Shared views | Rendering, formatting and controlled interaction; no network, model calls or write authority |
| Host design system | Controls, layout tokens, theme and fonts |

## Minimum runnable starter

One profile must support real input, a real configured model/agent response,
streaming text, cancellation/error feedback and persisted conversation reload.
Model credentials remain on the server. Existing authentication is reused; a dev
fixture identity must not silently become production authentication.

One authorized analytical tool must supply a chart, and one host mutation must
support edit, validation/preview and explicit confirmation. Preparation and
validation never write business records. Confirmation binds owned current state,
validated values/revision and entity revision. The host enforces these conditions
even if a client bypasses its controls. Retry must not duplicate a committed action.

Adapters preserve the host's conversation/turn/part identities and delivery order.
Document how resume/replay deduplicates delivery and how terminal/cancelled turns
treat late events. Do not introduce a universal transport or storage schema just
to align frameworks. A completed result retains identity while notes stream.

Trusted numeric prose uses explicit references, not numeric-text matching. A host
issued `value_references` context manifest binds each reference ID to an immutable
event sequence/type, result ID and JSON Pointer. The initial formatter accepts
exact decimal strings only. Each answer resolves only its captured manifest;
plain numbers, code and older Markdown stay literal. OpenUI/A2UI may wrap the same
controlled `ValueReference`; they cannot supply raw values or acquire source/write
authority through component properties.

Historical messages use their recorded protocol and payload versions. UI data
updates do not rewrite fact snapshots or implicitly requery today's record.
Successful host actions provide immutable, owned receipts from a durable provider
journal; conversation delivery can replay them after a crash without duplicating
the business action. History snapshots remain unchanged and later model responses
can distinguish prepared drafts from confirmed actions.
Unsaved form values are distinct from saved drafts and result facts. Pending sends
retain their identity across uncertain delivery; form refresh preserves local edits
and requires an explicit restore/discard choice before another confirmation. Copy of a
mutable draft requires a fresh authorized read; context is never promoted to answer.

## Template and distribution requirements

Use the receiving stack. An initial reference profile is evidence, not a mandatory
Python/React backend for every project. Reuse generators/framework conventions for
existing Rails hosts rather than copying an entire Rails application template.

Pin runtime packages and lockfiles. Accept an explicit workspace or versioned
tarball for the private response package; never depend on a developer's Wulin path
or silently fetch dependencies at render time. Record template, package and wire
versions independently. Document generated versus user-owned files; repeat
generation refuses conflicting files and preserves user configuration.

Templates must actually reach the target runtime through supported skill assets/
execution mechanisms. A worker-local directory that the agent cannot access is
not a usable template. New skill tool grants must be explicit and scoped; do not
alter global role permissions to make an experiment pass.

## Current gate: A2UI 1.0 feasibility

Use an isolated consumer and the published official renderer/core SDK, with exact
versions recorded. Register only trusted components that wrap the installed
`AnalysisResult` and `DraftPanel`; keep existing OpenUI/history adapters intact.
There is no arbitrary UI code execution, remote catalog loading or model-defined
callback/HTTP registration. Unsupported messages/catalogs fail visibly.

| Slice | Pass criteria |
| --- | --- |
| Chart | Host-produced analysis renders through the A2UI catalog with the same values, source/scope and canonical export |
| Form | Controlled values and exact decimal strings survive edit, preview and current-state reload; only an explicit host confirmation can commit |
| Updates | Stable surface/component identity survives supporting data updates without remounting the completed chart or resetting unsaved values |

Also verify unknown sources/components/functions are refused, provider context
cannot become an answer, and business null/false/zero remain distinct from absent
values and protocol deletion. A malformed UI must retain a readable canonical
fallback. Old-scope responses/actions cannot populate the new actor's UI.

The experiment may use deterministic synthetic providers; that does not establish
real-model routing, production auth, cross-platform compatibility or a complete
chat. Inspect installed SDK support rather than equating protocol 1.0 with every
renderer version. If a required boundary fails, record the failure and hold
adoption of that adapter instead of adding application-name conditions.

## Evidence required before skill extraction

1. The selected delivery path passes with package/protocol versions, executable
   tests and a real browser check recorded; document any adapter limitations.
   A2UI is optional and may remain isolated while canonical results are used.
2. A real Nexus agent creates or embeds the minimal chat using the template and
   supported capabilities, rather than being handed a finished consumer.
3. An independent review checks the real conversation and write lifecycle; agent
   SUCCESS is not acceptance. A second host verifies portability claims.

Only then extract the chat-building workflow/template into a skill. Keep the
existing result-integration skill usable independently.

## Feasibility result

The isolated experiment (`experiments/a2ui` on the `experiment/a2ui` branch)
verifies the official
A2UI 1.0 processor/React renderer against existing chart and draft components.
The narrow seam passes tests and browser checks, including exact money, stable
updates and canonical fallback. The published 0.15.0 SDK dependency graph is not
clean (`npm ls` fails), so adoption as a starter default remains held. No starter
or new skill is accepted as a consequence of fixture-only success.

## Protocol-independent starter candidate

The [reference template](../../../templates/chat-starter/README.md) composes the
existing response package with a small host-owned conversation store and streaming
agent adapter. The [generator](../../../script/create-chat-starter.mjs) requires an
explicit pinned package archive and an empty target. It copies no Wulin business
adapter or Nexus internals; all generated files belong to the receiving host.

Acceptance covers ordered replay, cancellation/late events, interrupted restart,
revision/ownership/expiry/entity conflicts and exact confirmation. A real Nexus
agent created the chat from skill-delivered assets in an isolated container; an
independent reviewer checked clean installation, real-model conversations, HTTP
record state and browser recovery. The Nexus
trial review (`experiments/nexus` on the `experiment/nexus-acceptance` branch)
records the earlier failed
host-shell attempt, corrections and the accepted reference-profile scope.

`chat_host_builder` is extracted on Nexus's `codex/chat-starter-trial` branch with
role-neutral instructions, references, pinned profile assets and an idempotent
materialization entrypoint. Production identity, other stacks and activation in
running workflows remain receiving-host work; no global role grants are changed.
