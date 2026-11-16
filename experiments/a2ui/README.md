# A2UI 1.0 compatibility experiment

This is a protocol/view experiment, not a chat starter or a production host.
It installs a packed response-ui artifact, the official React renderer and core;
no Wulin app imports, Nexus internals or business-name inference are used.
The synthetic in-memory provider is deliberately separate from the catalog.

## Reproduce

From the repository root with its normal development dependencies installed
(verified with Node 22.23.3):

```sh
node experiments/a2ui/prepare.mjs
cd experiments/a2ui
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run build
npm run verify
python3 -m http.server 3140 --bind 127.0.0.1 --directory public
```

Preparation builds/packs the current response package under ignored `vendor/`
and records its SHA256 under ignored `artifacts/`. Installation checks the pinned
lockfile: if the package changes, refresh the lockfile explicitly with npm install
and rerun acceptance. No registry access or package compilation occurs at render time.

`npm run verify` runs component tests, the browser bundle build and the complete
dependency graph check, writes `artifacts/verification.json`, and exits nonzero
if any check fails. With the currently pinned SDK it is expected to fail on the
dependency graph. This report does not assert manual browser or production host
acceptance; those require separate evidence.

## Ownership

- `bridge.jsx`: official custom Catalog wrapping existing `AnalysisResult` and
  `DraftPanel`, captured-result validation and a bounded surface adapter.
- `Sources`: immutable canonical facts and host-owned controlled values. Model
  wire props contain only captured source IDs, never values, HTTP URLs or callbacks.
- `fixture.mjs`: deterministic provider state and lifecycle assertions. Browser
  writes are memory-only and reset on reload. This is not auth/transaction evidence.
- `app.jsx`: diagnostic host composition. The real A2UI action dispatcher carries
  form intentions to the injected provider; it does not grant write permission.
- `test/`: actual SDK/React lifecycle tests, including asynchronous surface arrival,
  no chart remount on notes, exact decimal edits and fail-closed negative cases.

UI data updates affect notes; they cannot overwrite saved facts or unsaved form
values. A2UI's null-at-path deletion therefore remains separate from business
null/false/zero. A host taking the next step must bind current owned reads, server
validation and confirmation, scope transitions, persistence and idempotency.
This adapter deliberately enables no remote function calls or dynamic catalogs.

## Verified result (2026-11-12)

Wire protocol: **A2UI 1.0**. Published SDKs: **@a2ui/react 0.15.0** and
**@a2ui/web_core 0.15.0**, with React 19.2.0 and Zod 3.25.76. SDK versions and
protocol versions are independent. Official source inspected at
`8bf644a37d680a227296b8c0849a7f4b328b8b73` under `typescript/renderers/react`.

- Ten executable test groups pass; a browser renders the real donut and controlled
  form, retains an unsaved decimal edit during a note update, displays exact
  before/after values, and updates the provider only after confirmation.
- Unsupported UI falls back to canonical text; expired host scope refuses late UI
  updates. This does not certify transport resume or production authorization.
- **Strict processor validation is required.** Configure targetVersion and reject
  unknown elements; permissive/default processing did not reject an unknown
  component in the negative test. Catalog registration alone is insufficient.
- A normal `npm ci` succeeds, but **`npm ls` exits 1**: the published renderer pulls
  `@a2ui/markdown-it@0.2.2`, whose peer declares web_core `^0.14.0`, conflicting with
  0.15.0. No force, legacy-peer-deps, overrides or vendor patches were used.
- The published React package advertises `./styles/structural.css`, but that file
  is absent. This experiment uses host-owned CSS and custom components, without
  importing the missing stylesheet or copying SDK CSS into shared code.
- After refreshing the ignored dummy workspace package copy and restoring its
  locked dependencies with offline `npm ci`, repository-wide `bin/test-js` passes
  all 136 tests. No host manifest, lockfile or application source was changed.

### Version comparison

The same sources and ten tests were also installed/run in an isolated temporary
consumer against exact React/core SDK versions 0.14.0. Normal installation,
`npm ls --all` and bundling pass, but nine of ten tests fail at protocol parsing:
that SDK requires the draft wire literal `version: "v1.0"`, whereas the current
1.0 experiment sends `version: "1.0"`. The `v1_0` module export alone therefore
does not establish final wire compatibility. Do not silently rewrite protocol
versions or change the canonical contract to obtain a clean dependency tree.

| SDK pair | Dependency graph | Same wire/tests | Starter default |
| --- | --- | --- | --- |
| React/core 0.15.0 | Fails: markdown peer conflict | 10/10 pass | Held |
| React/core 0.14.0 | Passes | 1/10 pass; draft version literal mismatch | Rejected as a direct replacement |

**Decision:** the narrow component/protocol seam is feasible. Dependency health is
not clean, so do not make this SDK combination a starter default or promote this
experiment into the runtime package. Resolve the upstream packaging/version issue
(or separately verify a compatible supported version set) before that gate.
No chat-building skill is extracted from this fixture-only experiment.

Official references:
- https://github.com/a2ui-project/a2ui/tree/8bf644a37d680a227296b8c0849a7f4b328b8b73/typescript/renderers/react
- https://github.com/a2ui-project/a2ui/blob/main/specification/v1_0/docs/a2ui_protocol.md
- https://www.npmjs.com/package/@a2ui/react/v/0.15.0

The [minimum chat delivery contract](../../docs/intelligent-ui/architecture/chat-delivery.md)
defines the next stages and separates this result from full chat acceptance.
