# @wulin/response-ui

Private ESM package for canonical results and controlled forms. No Rails,
assistant-ui, HTTP client, approval store, DOM root ID, Tailwind or Wulin theme
provider is required. React views use native controls by default; hosts can inject
their design-system components. Styles read `--wulin-agent-font` and do not load
a font file. Set `--wulin-agent-font-family` when the host serves its own face.

```jsx
import {AnalysisResult, DraftPanel, ResponseSurface} from "@wulin/response-ui";
import "@wulin/response-ui/styles.css";

<ResponseSurface>
  <AnalysisResult result={analysisSnapshot} />
  <DraftPanel draft={currentOwnedDraft} values={values} loaded={loaded}
    busy={busy} editing={editing} error={error}
    onChange={setValues} onEdit={beginEditing} onAction={hostDraftAction} />
</ResponseSurface>
```

## Entries and ownership

| Entry | Responsibility |
| --- | --- |
| `.` | Result views, controlled forms, Markdown, opt-in theme boundary and `ResultView` |
| `./core` | Validation, exact numeric read adapters, form/value helpers, draft guards, canonical `resultText`, explicit result registry and presentation lifecycle policy; no React runtime imports |
| `./openui` | Optional `OpenUILayout`, `createResponseLibrary`, accessible tabs and source contexts |
| `./openui-contract` | `createVocabulary`, the built-in vocabulary, source-bound inspector and `serveValidator`; no React |
| `./openui-schema` | What a host component's `contract.js` imports: `z`, `sourceRef`, `fromSource`; no React |
| `./openui-kit` | What a host component's `render.jsx` imports: source hooks, `Panel`, `RichText` and other views |
| `./contracts` | TypeScript wire-contract types (type-only entry), not complete React component declarations |
| `./envelope.v1.schema.json` | Envelope shape; kind-specific semantics still require registered validators |
| `./styles.css` | Shared presentation styles/tokens; `wulin-agent-*` names are compatibility names |

```text
Host permissions / providers / HTTP / revisions / persistence
                         ↓
Host message or explicit-envelope adapter + trusted view/control registry
                         ↓
response-ui core / result and controlled form views / optional OpenUI surface
                         ↓
React / Recharts / Markdown / optional OpenUI renderer
```

- Shared: schema/value handling, draft confirmation checks, typed change preview,
  native form defaults, injected design-system bindings, immutable result
  rendering, snapshot export, explicit kind/role registry and bounded historical
  read adapters.
- Host: data access, measure semantics, authorization and full denominators,
  source registration, live draft loading, approval, expiry, revision checks,
  transactions, idempotency, transport and current-state export reads.
- Wulin-specific: tool-name/approval correlation and assistant-ui message
  selection. New hosts use explicit envelopes instead of copying them.
- OpenUI-specific: the component vocabulary, parser validation, captured
  reference binding, streaming ownership and fallback. The optional surface
  grants none of these by itself.

The package never derives business measures from fetched rows or turns
model-provided controls into write authority.

## Presentation lifecycle

Hosts pass their OpenUI capability, current-turn `pending` state and an already
validated composition to `presentationState` from `./core`. While composing,
mount neither canonical source views nor layout previews. Once settled, mount
one validated layout and only its uncovered results. Missing/invalid layouts or
rendering failures release canonical fallback; disabled hosts render directly.
Keep completed historical turns independent of later activity, and release pending
state on cancellation, transport failure and approval pauses. Host adapters own
turn boundaries and source ownership; this policy never chooses charts or writes.
Keep transport interruption separate from terminal model state: release read-only
fallback on a delivery failure, then reconcile when delivery resumes. Compare
source snapshots as well as identities; failed snapshots must not mask corrected
retries or resurrect older compositions.

## Explicit results

A new host sends `{version: 1, id, kind, role: "answer" | "context", payload}`.
Register `{validate, toText, View}` by kind in trusted application code with
`createResultRegistry`. `registry.plan` rejects duplicate IDs and separates context;
`ResultView` and `registry.exportText` use the same registered kind. Context cannot
be rendered/exported accidentally as an answer. Register new kinds explicitly;
model props cannot supply handlers. Legacy Wulin tool/message inference remains
in its adapter rather than becoming a rule for every host.

```jsx
import {AnalysisResult, DraftPanel, ResultView} from "@wulin/response-ui";
import {createResultRegistry, isAnalysisResult, isEditDraft, resultText}
  from "@wulin/response-ui/core";

// ResultView supplies `result`; DraftPanel consumes `draft`.
const DraftView = ({result, ...controlledProps}) =>
  <DraftPanel draft={result} {...controlledProps} />;
export const registry = createResultRegistry({
  analysis: {validate: isAnalysisResult, toText: resultText, View: AnalysisResult},
  draft: {validate: isEditDraft, toText: resultText, View: DraftView},
});

// Resolve/plan can throw TypeError: catch at the host ingestion boundary and
// present a readable error before adding the envelope to React state.
registry.resolve(envelope);
const {answers} = registry.plan(envelopes);
answers.map(item => <ResultView key={item.id} envelope={item} registry={registry}
  viewProps={item.kind === "draft" ? controlledDraftProps : {}} />);
```

`resolve(envelope)` returns the registered handler; `plan(envelopes)` returns
`{answers, context}`; `exportText(envelope)` returns a string and refuses context.
These calls do not load or refresh data. `viewProps` is trusted host state, never
properties copied from model output. A response ID must remain stable while the
same result receives supporting prose; a draft payload's ID identifies the host
resource and need not equal the envelope ID.

Callers supply immutable snapshots and preserve identity when only prose/diagnostics
change. Memoized charts do not replay entrance animation. `AnalysisResult` owns one
primary view, compact `ResultNotes` and lazy `AnalysisDetails`; `EmptyResult` presents
a scoped text status without an empty chart card/table. Copy projects the same
shares, Others, warnings and exact record text with `resultText`.

New temporal snapshots declare `scope.temporal`: calendar, grain, timezone, requested
period and observed-only missing-period policy. Missing periods are not zero.
Historical snapshots remain readable with a visible limitation and bounded numeric
normalization, without rewriting data or upgrading provenance.

## Controlled forms

`StructuredForm` consumes descriptors from `formFields` and emits complete next
values through `onChange`. `ChangePreview` presents typed before/after values.
`DraftPanel` additionally presents draft/review/terminal states; callbacks own all
side effects. Supported lifecycle actions are `save`, `validate`, `commit`, `cancel`
and `null` (reload); they are intentions, not HTTP methods or permission grants.

| Callback | Arguments | Host responsibility |
| --- | --- | --- |
| `onChange` | Complete next values object | Update local controlled values, preserving types |
| `onEdit` | None | Set `editing` to true for a validated draft |
| `onAction` | `save` or `validate` | Send the current values and current revision to the host |
| `onAction` | `commit` or `cancel` | Send the current revision; the host decides authority |
| `onAction` | `null` | Reload the owned current draft |

Pass `loaded: false` until the owned read succeeds, and `busy: true` during any
request. After accepting a host snapshot, replace both `draft` and `values` from
that snapshot and reset `editing: false`. A failed refresh must leave actions
disabled rather than make an old validated draft confirmable. On a conflict,
resolve the owned current state before allowing another action. `error` is a
display string; it does not by itself revoke `loaded` or refresh stale state.

The host resolves an owned current draft before setting `loaded`, supplies current
values, and handles errors/conflicts. Copy of a mutable draft requires a fresh
owned read before calling the pure serializer. Client confirmation guards are
convenience checks; the server must bind validated revision, values, ownership,
expiry and entity revision, and enforce transaction/idempotency behavior.

Descriptors use a versioned object/scalar subset with explicit `x-field-order`.
Unsupported unions, arrays and references return null for a host-owned fallback.
Zero/false/null stay typed; decimal money uses strings. Numeric edits that cannot
round-trip safely remain invalid text, never silently rounded numbers. Object-key
order alone does not dirty a form or invalidate a reviewed snapshot.

Pass `components` to bind Button, Badge, Input, ChoiceInput and Surface. Wulin's
compatibility wrappers inject its shadcn primitives; a standalone host needs no
adapter. Stable component identities avoid remounts. Supporting text, controls,
chart typography and spacing use host-overridable CSS variables. `RichText` can
transpose verified record tables using supplied field labels; JSON overflow uses
rendered measurements, not guessed line counts.

## Build and acceptance

From this repository after installing its development dependencies:

```sh
node script/build-response-ui.mjs
bin/test-js
```

The build emits clean ESM artifacts; consumers do not need a JSX transform for
package internals. Wulin keeps its HTTP/approval adapter outside the package.

The package is not published; see docs/intelligent-ui/roadmap.md for what it
still lacks. Do not infer missing capabilities from the wire types.

## Trusted value references (0.2)

Full-text numeric matching and `decimalTextValues` are removed. `RichText` accepts
`valueReferences={referenceBindings(turn.results)}` from the host. Only explicit
`[[value:ID]]` markers in ordinary Markdown display a referenced value; other
numbers and all inline/fenced code, links and raw HTML keep their original text.
`referenceBindings` returns `undefined` when no reference manifest is present,
so legacy Markdown stays literal even if it contains marker-shaped examples.
A present empty/unsupported manifest enables fail-closed handling: unknown or
invalid references display “Value unavailable”. The Markdown tokenizer recognizes
unescaped markers in source syntax; escapes and character entities remain literal.
Later turns never change earlier bindings.

The host issues version-1 `value_references` context envelopes using the public
`value-references.v1.schema.json`. A reference binds a stable ID to an immutable
conversation event sequence, event type, result ID and JSON Pointer into its
payload. The initial presentation vocabulary is exact decimal strings. The host
must authorize the source, derive the format from declared metadata, resolve the
path without model-supplied raw values, and persist the manifest with the answer.
Bind each answer to its own captured manifest; do not resolve historical refs
against current mutable records or a conversation-wide value pool.

`ValueReference` is the same controlled display boundary for OpenUI adapters:
pass a reference ID and host-owned bindings, never a raw model-supplied amount.
`valueReferenceText` reuses the form's exact-string formatter, preserving signs,
all fractional digits and trailing zeros without floating-point conversion.
The protocol adapters remain optional and have no write/data authority.

## OpenUI composition

OpenUI entries require the pinned optional peers `@openuidev/react-lang` 1.1.0,
`@openuidev/lang-core` 1.1.0 and Zod 4.6.7. Core/canonical result views do not.
`contractLibrary.prompt()` exposes the actual component signatures to the agent;
`inspectPresentation` checks the same source contracts used by the renderer.
Use native OpenUI Lang, not a parallel layout-plan JSON vocabulary.

`createResponseLibrary(overrides)` supplies reusable data and layout views with
host-owned interaction bindings. A host overrides any component by name; the
override receives OpenUI renderer arguments `{props, renderNode}`. `DraftEditor`
and `FollowUp` need a host binding; without one the component reports that it is
unavailable. To restyle tabs, override `Tabs` and pass `tabItems(props,
renderNode)` to your tab widget. Validate before rendering, and preserve original
results on failure. Source kinds are declared in `src/openui/sources.js`; each
built-in layout container is a folder in `src/openui/containers` and each
content component a folder in `src/openui/components`; `src/openui/internal` is
not public.

### Host components

A host adds or replaces components without changing this package. It keeps the
same folder layout in its own project, `<components>/containers/<Name>` and
`<components>/components/<Name>`, each with `contract.js` (importing only
`@wulin/response-ui/openui-schema`) and `render.jsx` (importing
`@wulin/response-ui/openui-kit` and its own code). A host component replaces a
built-in of the same name. Describe the project in `openui.config.json`:

```json
{
  "components": "src/openui",
  "sources": "src/openui/sources.js",
  "overrides": "src/openui/renderers",
  "generated": "src/openui/generated",
  "server": "server/openui",
  "preamble": "Write OpenUI Lang in the present_openui ui argument."
}
```

`components`, `sources` (a module exporting extra `sourceKinds`) and `overrides`
(one `<Name>.jsx` per restyled component) are optional. Then run, with esbuild
installed as a development dependency:

```sh
npx response-ui openui build            # write the generated files
npx response-ui openui build --check    # in CI: fail when one is stale
```

It writes `vocabulary.js`, `renderers.js` and `overrides.js` to `generated`, and
`prompt.txt`, `manifest.json` (with `source_kinds`) and a self-contained
`validator.cjs` to `server`. Commit them. The host renders with:

```js
import {createResponseLibrary} from "@wulin/response-ui/openui";
import vocabulary from "./openui/generated/vocabulary.js";
import renderers from "./openui/generated/renderers.js";
import overrides from "./openui/generated/overrides.js";

const library = createResponseLibrary(overrides, {vocabulary, renderers});
```

and inspects with `vocabulary.inspectPresentation(result)`. Its server sends the
`prompt.txt` text with the composition tool and pipes `{ui, sources}` JSON to
`node validator.cjs`. The package also exports the built-in vocabulary's
`inspectPresentation` for hosts with no components of their own.

`DraftController` / `DraftControllers` in `./core` are optional state helpers with
host-injected request/validation callbacks. `DraftStateScope` and `DraftRecovery`
in the React entry retain state across view remounts and display explicit recovery.
Hosts choose the scope identity, transport, authorization and write handling; the
package has no built-in HTTP client. Dispose a scope on identity changes. Unsaved
edits are memory-only; durable draft state still comes from a fresh owned read.
