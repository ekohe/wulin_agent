# OpenUI runtime architecture

This opt-in adapter uses Thesys `@openuidev/react-lang` and `lang-core` 1.1.0,
Zod 4.6.7, the existing Rails/ruby_llm transport and assistant-ui. It introduces
no Gateway, model-provider replacement or browser-facing generic tool gateway.
Runtime observability is disabled. Install/build with `OPENUI_TELEMETRY_DISABLED=1`.

## Boundaries

| Layer | Responsibility |
| --- | --- |
| Host adapters | Authorized data, metric definitions, units, field rules, validation, transactions and writes |
| Ruby Presentation | Current-turn result references, immutable snapshots and identical draft reuse |
| OpenUITools | Chat-only composition, at most two attempts and one success, bounded SDK validation |
| Component contract | Versioned positional signatures; generated prompt/schema/validator/manifest |
| Turn presentation | Source ownership across assistant continuations, one execution trace, result export and historical notes |
| Controlled React views | Accessible analysis, summary, notices, editor and outcome states; host theme tokens |

`present_openui` is available only to opted-in chat clients, not generic MCP clients.
Ordinary chat remains Markdown. A successful analysis/draft result receives a
`ui_ref` equal to its actual tool-call ID. The model supplies references, not data.
The server resolves only captured sources and attaches snapshots to the result.

## Contract

The vocabulary is declared once, in `packages/response-ui/src/openui`:

| Path | Who edits it | Holds |
| --- | --- | --- |
| `containers/<Name>/` | You | One layout container: `contract.js` and `render.jsx` |
| `components/<Name>/` | You | One content component: `contract.js` and optional `render.jsx` |
| `sources.js` | You | The source kinds: host results a component may read |
| `schema.js`, `kit.jsx` | No one | The only imports a folder may use; stable for components |
| `generated/` | `bin/test-js` | Indexes of the folders; never edited by hand |
| `internal/` | Library maintainers | Registry, slots, tiers, layout, validation and host binding |
| `index.js`, `contract-entry.js` | No one | The entries hosts import (the latter without React) |

The model prompt, JSON schema, server validator, layout policy and renderer
vocabulary derive from those declarations. The generated manifest supplies Ruby's library identity, SDK version
and the result displays that may become sources. The stable library identifier is
`wulin-ui`; the OpenUI result's `version: 1` identifies its contract. The SDK
version is tracked separately as `runtime_version`.

Mixed analysis, draft explanations and user-clicked follow-up questions are
allowed. An explicit chart request must retain a view that shows the chart.

### Adding a component

Every component the model can use is one folder, named after it:
`containers/<Name>` for a layout container that holds other components,
`components/<Name>` for content. Both live in `packages/response-ui/src/openui`
and follow the same rules. Adding or changing one touches only its folder.
`bin/test-js` rejects a folder that imports anything but `../../schema.js` (from
a contract), `../../kit.jsx` or a package (from a renderer), or files in the
folder itself.

1. Create `contract.js` in the folder. Its default export tells the model how to
   use the component:
   - `slot` (usually `"content"`), `description` and `props` (a function
     returning a zod object; import `z`, `sourceRef` and `fromSource` from
     `../../schema.js`). The description is the model's only usage guidance:
     say when to use it and which sibling component to prefer instead.
   - A container's `props` receives `slot` and names the slots its children
     accept, such as `props: (slot) => z.object({children:
     z.array(slot("content"))})`; its render.jsx draws them inside `Panel` from
     the kit. Exactly one container is the `root`.
   - For a component that reads a host result: `source` (a source kind),
     `primary` when it makes that source visible, `shows` (what it displays,
     matched against the source kind's needs), `owns` when it already includes
     the source's summary, scope and rows, and `check(props, source)` for a
     property rule.
   - `order`, its tier among siblings: `alert`, `data` (default), `prose` or
     `actions`. `note(props)` returns assistant-authored text it carries.
   - `host: true` when each host must supply the interaction.
2. Add `render.jsx` in the folder with the default renderer, importing from
   `../../kit.jsx`. A `host` component may omit it, so each host's
   `createResponseLibrary` override renders it. A `host` component's
   `render.jsx` receives that override as `Host`.
3. Run `bin/test-js`. It regenerates the indexes, prompt and validator, then
   fails if a component has no renderer. Commit them with the folder.

A host restyles a component by overriding it by name in `createResponseLibrary`;
the override receives `{props, renderNode}` and the contract stays shared. In
the Rails host each override is one file,
`app/javascript/wulin_agent/openui/renderers/<Name>.jsx`, named after the
component it restyles; `bin/test-js` indexes them and rejects a name that is not
a declared component.

### Adding a source kind

Add one entry to `sourceKinds` in `sources.js` (the result `display`, its
validator and what a composition must show), return that `display` from a host tool, and add its
standalone view to `app/javascript/wulin_agent/components/resultViews.jsx`. No
Ruby change is needed: the runner reads the accepted displays from the generated
manifest.

Analysis already supplies trusted facts, scope and accessible details. Avoid
repeating those in Text, Scope or a separate total-only panel. Use Tabs when the
user requests alternative views. Primary results own their surfaces; Cards group
related content rather than adding a redundant title to one standalone result.

Summary and the default analysis view derive conclusions from the canonical
snapshot: leaders for ranked data, selected totals, and shares only when complete,
additive, non-negative, partitioned coverage permits them. They do not use model
numbers. Currency and precision are explicit metadata. Decimal form values stay
strings and are never rounded through floating-point conversion.

DraftEditor owns all draft state and write actions. DraftHelp is stable guidance;
Notice is visibly assistant-authored supplementary information, not live draft
status. Host validation errors/warnings stay visible. Historical Text in draft
programs and original assistant prose remain labelled preparation notes.

The parser rejects unsafe queries/mutations, reactive expressions, unresolved
statements, unknown references, incompatible source types and duplicate views.
Validation runs on both server and client. The client retains original results
until a valid final composition owns them; renderer failure releases ownership
across the turn. No layout repair reruns a query or grants write authority.

## Generated artifacts and deployment

`bin/test-js` runs `script/build-openui.mjs` before the tests. It writes the
component indexes (`packages/response-ui/src/openui/generated`,
`app/javascript/wulin_agent/openui/generated`) and the server files in
`lib/wulin_agent/openui`: `prompt.txt`, `manifest.json`, `validator.cjs` and the
license notices. They are committed because the gem and its hosts read them as
files; the gemspec packages tracked files using git ls-files. `.gitattributes`
marks them `linguist-generated`, and CI fails when any differs from a fresh
build.

The validator is self-contained: server-side npm modules are not required, but
**Node >=22 on PATH is required in opted-in deployments**. Validation is limited to
16,000 UI bytes, eight unique references, five seconds and a 96 MiB Node heap.
A missing/crashed/timed-out validator falls back to the original result display.

Changing signatures, validation semantics or interaction authority after deployment
requires an explicit contract version change and historical fixture coverage.
Before the first deployment, refine the initial contract without adding
compatibility layers for experimental formats. Do not silently reinterpret
deployed programs. Complete-result inspections are cached against immutable snapshots.

## Streaming and interaction

With OpenUI enabled, tool results are trusted inputs to composition. Hosts use
`presentationState` from the shared core to hold canonical views and layout
previews until the current turn settles, then mount the validated layout once.
Uncovered results, missing/invalid layouts and rendering failures retain canonical
views as fallback. Disabled hosts render directly. Cancellation, errors and
approval pauses release fallback; a resumed turn may compose again. Completed
historical turns stay visible while later turns run. Host lifecycle adapters own
turn boundaries; shared components never fetch, execute tools or infer intent.
Source identity includes the captured snapshot, not only its reference. Repeated
source deliveries share one canonical fallback. Valid source snapshots embedded
in old layouts remain readable even when the saved layout no longer validates.
Rendering failures belong to an immutable layout snapshot; a corrected retry may
reuse its call ID without inheriting the earlier failure.

RubyLLM argument deltas produce ephemeral `u:` layout previews. The client merges
preview/start/arguments/result by tool-call ID. Previews never claim ownership or
enable draft actions; only completed, validated programs are persisted/replayed.
Providers without argument streaming still produce the completed layout.

DraftEditor loads current owned state before enabling actions. Review is tied to
exact revision/values; committing is an explicit user action. Copy saved draft
performs another owned GET at click time and fails rather than copying stale state.
Analysis export keeps its historical scope, rows and denominator; model prose is
not substituted for exported figures. Unsaved local draft edits are not exported.

Approval replay correlates terminal results by original call ID and tool name,
including explicit rejection/expiry/failure. A later unrelated call or assistant
message cannot settle a grant. The server remains the authority for approval.

## Reuse and acceptance

Presentation views (`DraftPanel`, `ResponseTabs`, `AnalysisSummary`) do not
import the OpenUI SDK. Host adapters provide canonical results; the Rails host
binds these views to OpenUI components through `openui/renderers/`. Read-only
result views live in `packages/response-ui`; see [package reuse](reuse.md).
Reuse the contracts and adapter checks without copying demo business rules.

Verify natural prompts without UI vocabulary; correct fields and tool counts;
ranking versus composition; explicit Others; mixed explanations; validation and
confirmation; expired/revoked access; exact approval replay; copy after commit;
keyboard navigation; 320px reflow; and theme contrast.

The dummy's production NODE_ENV build suppresses the SDK's automatic development
Inspect overlay. Keep model/configuration controls outside the result hierarchy.
Source specifications: [components](https://www.openui.com/docs/openui-lang/defining-components),
[renderer](https://www.openui.com/docs/openui-lang/renderer),
[assistant-ui integration](https://www.openui.com/docs/build-agents/assistant-ui).

## Visual components

OpenUI uses the host's controlled views and semantic tokens. See the
[styleguide](styleguide.md#visual-components-and-asset-maintenance) for shadcn
provenance, scoped asset generation, font setup and the development preview.

## Response semantics

OpenUI is a layout adapter, not the authority deciding which tool output answers
the request. See [response contracts](contracts.md). `ResponsePolicy`
operates before the OpenUI binding. `responsePlan` is a pure selection function;
`planTurn` injects the validated OpenUI composition. Rendering and clipboard use
the same selected sources, including when composition fails.

Record results and simple counts have native renderers; they do not require a
new OpenUI language version. Existing analysis/draft layouts remain compatible.
