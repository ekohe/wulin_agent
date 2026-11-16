# Nexus chat-builder acceptance

The Python/React Create profile delivers a runnable agent chat using the shared
`@wulin/response-ui` package. Nexus's local `codex/chat-starter-trial` branch carries
`chat_host_builder`; main and running deployments are unchanged. Production identity
and other receiving stacks require host integration.

## Delivery and rendering boundaries

`ScriptContext → ActionBus → container-backed shell/filesystem` delivers the text
profile. Its manifest pins each file; repeated delivery verifies matching assets,
while partial/modified targets fail without overwrite. The receiving project
supplies the private response archive through a trusted artifact channel. The
lockfile checks its bytes before generating into an empty application directory.
No Wulin checkout, source symlink or copied shared view implementation is required.

Author profile files in `templates/chat-starter` and
`script/create-chat-starter.mjs`. Export with:

```sh
node script/export-chat-profile.mjs EMPTY_DIRECTORY
```

Review the exported manifest with its files. Do not hand-edit skill distribution
copies. When rebuilding an unpublished archive, verify that the template lockfile
integrity matches its actual bytes; npm can retain the old digest for an unchanged
file dependency path. The generator deliberately refuses that mismatch.

Template v5 / response-ui 0.3.1 shares the actual OpenUI component definitions,
inspector and semantic React views with Wulin. The generated prompt exposes typed
component signatures; the model supplies native OpenUI Lang and trusted result IDs.
There is no parallel layout JSON DSL, keyword router or second skill catalog.
The host binds and validates this turn's source snapshots; invalid/unsupported
layouts retain canonical result views. The production browser build excludes the
OpenUI development inspector.

`createResponseLibrary` supplies layouts, charts, summary/table/metric/scope views
and accessible tabs. Hosts bind controlled forms, follow-up behavior and optional
theme primitives. Form editing starts after layout ownership settles; switching
tabs keeps mounted controllers and local edits. The host retains authorization,
revisions, recovery, confirmation and writes. A2UI remains a separate adapter.

Numeric prose uses explicit host-issued `[[value:ID]]` references, preserving exact
decimal strings and immutable event sequence/path bindings. No manifest means
literal Markdown. IDs, dates, versions, escapes, entities, links and code are not
scanned for numeric replacements. Old canonical results and OpenUI v1/v2 remain
readable without migration.

## Verification

| Gate | Evidence |
| --- | --- |
| Shared/Wulin views | 149 JS checks, including historical signatures, source validation and shared renderer with injected controller |
| Rails adapter | 50 OpenUI/runner examples; JavaScript and Sass host build |
| Starter | 28 JS and 29 Python checks; actual parser, source identity, forgery rejection, bounded correction, receipts and form recovery |
| Nexus | Ruff check/format; full suite 2415 passed, 38 skipped |
| Independent consumer | Actual ActionBus materialization/reentry and stable source hash; empty npm-cache install, tests, build and dependency checks in a disposable container |
| Real model | Native OpenUI Tabs with Analysis and controlled DraftEditor over exact issued snapshots; review-only, no record submission |
| Browser | Chart/form rendering, tab navigation, retained local edits and conversation replay |

The current cold trial uses a read-only container root, dropped capabilities,
no new privileges and a single project bind mount. It has npm registry access
for the cold install, but no host credentials, Docker socket or host PID namespace.
Configured model calls run separately with synthetic data; credentials stay on
the development server. Deterministic ActionBus delivery and real model UI selection
are separate checks; neither alone proves unattended delivery on every host.

Run the real-model verifier against a disposable development host without writing:

```sh
python3 experiments/nexus/verify-chat.py \
  --url http://127.0.0.1:3156 --scenario experiments/nexus/scenario.json \
  --output /tmp/chat-acceptance.json --allow-model-calls --review-only
```

For an explicitly authorized synthetic confirmation test, replace `--review-only`
with `--confirm-synthetic-write`. It validates exact values, commits once, retries
idempotently and checks follow-up references against the durable receipt. Normal
unit tests never call external models. Check actual provider state separately.

`fault-proxy.py` is an opt-in loopback fixture for lost acknowledgements and failed
validation delivery. It is not an application gateway. Local unsaved edits remain
in memory; pending send identity and saved drafts survive reload.

Earlier acceptance exposed a host-shell run that stopped unrelated previews and
removed reviewer artifacts; it was rejected. Generation/review now use separate
phases with explicit container-backed execution and no host fallback. Other retained
limits: model prose can still be wrong, synthetic identity is not production auth,
and a working profile does not provision an organization's artifact service.

The compatibility review adds shared, host-injected draft controllers and recovery
views. Hosts scope controllers to conversation identity so layout fallback cannot
discard edits or in-flight acknowledgements. Old owned-read revisions are rejected;
reordered JSON object keys retain source identity. Streaming render failures retry
on new input or completion, while completed failures restore canonical views.
The model adapter permits a final text-only response after its tool budget ends.
