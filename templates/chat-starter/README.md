# Reference chat starter (candidate)

A small development chat host using the installed `@wulin/response-ui` package.
It provides real input, incremental model output, durable conversation replay,
stop/error feedback and agent-composed OpenUI layouts using shared chart/draft
components. No Nexus engine, Rails, assistant-ui or business intent matching is
required. A2UI remains a separate optional adapter.
This is one Python/React reference profile, not a required stack for other hosts.

This is a development reference profile. Integrate the receiving host's identity,
permissions and deployment lifecycle before production use. Select a profile to
fit the application rather than treating this Python/React stack as universal.

## Generate and run

From the Wulin repository, build/pack the response package using the normal
package build and `npm pack`, then pass that archive explicitly:

```sh
node script/build-response-ui.mjs
npm pack ./packages/response-ui --pack-destination /tmp
node script/create-chat-starter.mjs /tmp/my-chat --response-package /tmp/wulin-response-ui-0.4.0.tgz
cd /tmp/my-chat
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run build
npm run serve
```

Node >=22 and Python >=3.10 are required. The generator verifies archive integrity
against the template lockfile, copies a relative local dependency, and refuses any
nonempty destination. It does not install dependencies, start services, change
existing applications, overwrite user files or access model credentials.
All generated files become host-owned; regenerate into a new empty directory to
compare updates. `.chat-starter.json` records template/package/event versions.
The private archive is required and not published by the generator.

A receiving host can use a trusted artifact-channel configuration instead of a
Wulin checkout. Supply `--artifact-config /path/to/response-package.json` instead
of `--response-package`; configuration version 1 accepts exactly one `path`
(relative to that config file) or `url` (HTTPS; loopback HTTP for development):

```json
{"version":1,"url":"https://your-artifact-channel.example/response-ui.tgz"}
```

The host supplies the location; lockfile integrity still determines accepted
bytes. Downloads have a timeout/size limit and reject redirects. The config and
credentials are not copied into the generated app. For authenticated channels,
use the host's existing artifact client to stage a local file and pass a path
config. No public registry location or credential policy is assumed. To verify a cold
consumer from delivered materials without reusing `node_modules` or npm cache:

```sh
node MATERIALS/templates/chat-starter/verify-cold.mjs MATERIALS ARTIFACT_CONFIG EMPTY_APP
```

Run this in the receiving environment with network access to its configured npm
registry. The verifier also checks that a different archive is rejected before
creating the application; generated source remains available for review.

Before starting `npm run serve`, configure the server environment:

- `CHAT_COMPLETIONS_URL`: a trusted Chat Completions streaming endpoint, including
  its full path. Select a provider whose documented stream supports tool calls.
- `CHAT_MODEL`: the configured model ID.
- `CHAT_API_KEY`: optional server credential. It is never exposed in config/JS.

No model endpoint is selected or contacted by default. Use synthetic prompts/data
for initial integration; receiving hosts decide what data may leave their boundary.
The browser is at http://127.0.0.1:3150. Reload restores the same conversation from
SQLite. `--db` and `--port` can be passed to `python3 -m host.server` directly.
Only the public build directory is served; source, credentials and database stay
outside that directory. Stop seals the turn against late output; a blocking
upstream HTTP read can take up to its timeout to unwind, so this does not claim
immediate provider-side cancellation or zero billing after stop.

## Model-driven component composition

`TurnResults` maps this host's terminal turn status into the shared core's
`presentationState` policy. Source results and partial layouts stay unmounted
until settlement; only the accepted composition owns the rendered result.
See the installed package README for fallback and lifecycle semantics.


`npm run build` (also the test setup) generates the model prompt and standalone
validator from the installed package's OpenUI contract. Node must remain available
on the Python server for bounded validation. No Wulin source checkout is needed.

The host registers `present_openui` with the generated component signatures. The
model chooses components and supplies native OpenUI Lang plus result envelope IDs;
the host binds only results validated in this turn. It accepts one successful
composition, with one correction attempt. Invalid layouts preserve original result
views. Text and warnings are supporting prose, never a source of business values.
Use `read_value_references` when exact values are necessary in prose.

The browser uses the same contract and shared renderer, verifies captured source
identity before replacing original views, and retains legacy results unchanged.
Editors become interactive when the turn ends, after layout ownership is settled.
Conversation-owned draft controllers survive layout failure and view remounting;
refresh still requires an explicit restore/discard when local edits differ.
Older owned-read revisions cannot replace newer state.
`DraftResult` retains authorization, revisions, recovery and confirmation; generated
props cannot add handlers. New domain tools belong in the provider, not in a prompt
keyword router. To extend the vocabulary, define a semantic component with a typed
source contract, validator and view in the shared package; regenerate the prompt
rather than maintaining another component list in a skill.

## Replace the host adapter

`--provider YOUR_MODULE` loads trusted application code. The included
`examples.demo_provider` owns synthetic resource data only and demonstrates these
methods; its small scalar validator is not a general JSON Schema implementation.

| Method | Responsibility |
| --- | --- |
| `tools(owner, conversation)` | Authorized tools, each with `effect: read/prepare` and a Chat Completions function definition |
| `invoke(name, args, owner, conversation)` | Scope and argument validation; authorized query/aggregation or draft preparation; canonical envelope |
| `validate(envelope)` | Kind-specific current contract validation before persistence |
| `reference_fields(envelope)` | Trusted projection of immutable source field paths, format, label and context; no inferred business names |
| `receipts(owner, conversation)` | Owned immutable draft-action journal; written in the same transaction as the action and replayable after a lost response |
| `draft(owner, conversation, id, request)` | Owned current read (`request=None`) or save/validate/commit/cancel, revisions, typed validation, expiry, entity conflict, transaction and idempotency |

Preparation accepts a field patch derived from the host descriptor: omitted fields
retain their current owned values; explicit null clears optional fields. The full
form API requires declared required fields and normalizes absent optional fields
to null. The model tool schema declares optional-field nullability explicitly.
Scalar validation/constraints come from the same descriptor; example-specific
precision is a pattern in example metadata, not a field-name rule in the runtime.

The model sees only registered read/prepare tools. Confirmation uses a separate
host HTTP path and cannot be enabled by model-generated callbacks. The synthetic
provider binds drafts to owner and conversation, preserves money strings, zero,
false and null, and makes confirmation retry idempotent. Add new supported result
kinds to the trusted frontend registry, rather than inferring them from tool names.

`host/agent.py` is a replaceable outbound streaming adapter. A Nexus deployment
can implement its own agent adapter at `Runtime(..., agent_run=...)`, preserving
conversation/turn/part IDs and cancellation semantics; it need not adopt this model
API. The runtime admits text and validated canonical results, never executable UI.
Historical result events are immutable. An owned current draft is loaded separately
before enabling actions; failed actions disable writes while retaining local values.
A fresh read compares against the working copy. Restore reapplies only user-edited
fields over the latest saved state, preserving unrelated concurrent changes, and
requires validation again. Discarding edits during an owned refresh invalidates
the earlier recovery decision. An incompatible refreshed form keeps the old
proposal readable and blocks restore; use saved values or prepare a fresh draft.
A different terminal snapshot keeps the unapplied
proposal readable without enabling confirmation. Working form edits are memory
state; full page reload restores saved state, not unsubmitted form input.
Notes retain captured result references instead of remounting charts.

## Explicit value references

The host adds the read-only `read_value_references` tool. It projects authorized
captured results and durable receipts through `Provider.reference_fields`, resolves
exact values at their JSON Pointer paths, and issues a version-1 `value_references`
context result. The example projection uses the form descriptor's `format: decimal`
fields; adapters for other result contracts can supply their own declared paths.
There is no amount/name inference in the runtime.

The agent cites `[[value:ID]]` in prose using a host-issued ID. The shared view
binds only that answer's captured manifest and reuses precise decimal formatting.
Unknown IDs fail closed. Inline/fenced code, links, IDs, dates, versions and all
plain numbers are literal. Old v1/v2 messages have no manifests and remain literal;
there is no numeric matching or automatic historical backfill. Without a reference
manifest, marker-shaped examples remain ordinary Markdown. With a manifest,
reference syntax respects Markdown escapes and entities. Nullable/empty display
metadata uses field-path fallbacks before host issuance; invalid projections are
isolated by source and logged without values. Frontend manifest validation remains
strict. Source snapshots
remain immutable when subsequent operations change a record. References are not
standalone answers or authority to query/write anything. The first format is
exact decimal strings; further formats require an explicit contract extension.

Template v3 providers add `reference_fields`; response-ui 0.2 removes the earlier
text-value matching API. OpenUI/A2UI integrations may wrap `ValueReference` using
these same bindings, without changing the host's source or write boundaries.

## Transport, ownership and limits

Template version 3 emits conversation protocol version 2 and reads historical
version-1 turns without rewriting snapshots. A new independent `operation` event
has `turnId: null` and a version-1 draft-action receipt containing `id`, `action`,
`sourceId` and the canonical draft `result`. It never reopens a terminal model turn.
The provider journals each action with its write; the host synchronizes receipts
idempotently into conversation delivery and model context before a new response.
Old writes have no fabricated backfill: the owned current-draft read tool remains
available. Deploy the matching server/client when updating this profile.

The browser polls an ordered
cursor every 250 ms. This intentionally simple delivery adapter can be replaced by
SSE/WebSocket or the receiving framework's transport. Identical sequence replay is
ignored; gaps, unknown versions and cross-conversation delivery fail visibly.
Turn IDs deduplicate submissions. A pending send is kept in injected storage
(sessionStorage in this profile), including across reload; uncertain delivery is
retried with that same ID and reconciled from server events. An unavailable
history read retains the known conversation; confirmed missing/denied state is
handled separately, including non-JSON gateway errors. Invalid/inaccessible
pending storage blocks sending while leaving history readable; check storage
again or explicitly start a new conversation without resending old input.
Receiving hosts must scope/clear browser storage with identity.
No automatic model/tool replay or business confirmation is performed. Cancellation and terminal state are serialized
with event writes; restart marks unfinished turns interrupted instead of silently
restarting a potentially effectful tool. No automatic agent/tool retry is supplied.

This executable server requires explicit `--dev`, binds loopback and uses a single
development identity. Origin/Host checks are a development safeguard, not production
auth. Embed into the real host's identity, permissions, CSRF and transport/store
lifecycle before deployment. SQLite and a process-local lock are one-process
reference choices, not multi-worker coordination. Large-history retention, model
context budgets, provider error diagnostics, production observability and remote
access require receiving-host design. Model responses can still be wrong; protocol
fixtures do not certify natural-language intent or business correctness.

## Verify

`npm test` runs ordered-delivery tests plus HTTP/store/agent-provider tests. The
upstream model is a local protocol fixture; no external model is contacted.
`npm run build` and `npm ls --all` must also pass. Browser acceptance must check
chart+draft composition, preview without a write, explicit confirmation, reload,
notes without remount, and cancellation/error feedback. Real Nexus template use
and an independent receiving host remain separate gates before skill extraction.

For a repeatable **synthetic** browser preview, run `python3 -m tests.preview`
after building. It starts a local model-protocol fixture and a separate preview
database; it sends both tools for each request and does not interpret user intent.
The normal server never selects this fixture implicitly.


A browser-only recovery fixture can be bundled separately for manual regression:

```sh
npx --no-install esbuild tests/layout-recovery.jsx --bundle --format=esm --jsx=automatic --outfile=public/recovery.js
```

Serve a local test page with `<div id="app"></div>` and a module script pointing
to `recovery.js` (plus its emitted CSS). Enter a local Note, select **Fail layout**,
then **Restore local edits**. The note and exact decimal must survive. This fixture
stubs owned reads and rejects mutations; it does not use a model or business data.
