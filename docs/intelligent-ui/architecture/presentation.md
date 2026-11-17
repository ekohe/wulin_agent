# Conversation presentation contract

The engine root owns semantic tokens in `_standards.scss` and host palette/font
mapping in `_theme.scss`. The development-only `/wulin_agent/ui_preview` page is
the interactive reference. It uses illustrative data and makes no record writes.
The Sass entry point lists the cascade order of the theme, shell, conversation,
form, composer, data, dialog and result modules; hosts can override the tokens,
and the existing color contrast checks still apply.

| Role | Default |
| --- | --- |
| Primary content | 14–15px body, 18–20px headings |
| Table, field label, auxiliary action | 13px |
| Input, Select, primary action | 40px minimum height |
| Auxiliary action | 28px minimum height, explicit outline/ghost variant |
| Spacing | 4, 8, 12, 16, 24px |

Controls can grow for wrapped text. Preserve focus indication and zoom/reflow;
small visual controls must retain usable pointer targets. Hosts can override the
root tokens. Do not introduce global element resets or unscoped utilities.

Use explicit Button variant/size props, never infer them from class strings.
Copy is an auxiliary action; confirmation is primary. OperationReceipt is a
compact status, not a Card. ChangePreview uses aligned caption and cell padding,
wrapping content and its own horizontal overflow; generic grid sticky headers
apply only to column headers. Approval and draft flows share control primitives,
while keeping their separate permissions, validation and state machines.
Approval field order is carried in an explicit `x-field-order` schema annotation;
JSONB object-key order is not a presentation contract.

OpenUI selects semantic components and source references. It cannot supply CSS,
font sizes or arbitrary class names. Renderer defaults determine presentation.
Review narrow and wide layouts, long labels/values, keyboard focus, errors,
loading, editing, review and terminal states after changes. Check live chat as
well as the fixture page; preserve exact schema types and canonical data.

Shadcn adaptations are reproducible with `node script/import-shadcn.mjs` followed
by `node script/build-ui.mjs`. Generated utility styles use semantic variables,
not a second independent sizing scale. Host compatibility rules remain in the
scoped adapter; avoid adding competing overrides to individual product views.

Response rendering and export must share `responsePlan`; do not implement a
second visibility rule in a component or copy handler. Preparation grids belong
in diagnostics unless explicitly requested as answers. Record snapshots must
identify saved versus submitted values. Notes share the safe Markdown renderer.
Raw JSON mounts only when opened, with an explicit scroll hint, focusable code
region, bounded height and expand action. Copy is an outlined auxiliary action
with a short visible label and contextual title. Completed turns keep their actions
while later turns run; active streaming and approval continuations use the shared
turn-action policy. Copy reuses the canonical export plan and reloads an owned
draft with matching identity and a non-regressing revision.

Button icons and labels use `--wulin-agent-icon-label-gap`, derived from the
compact spacing token, in both themes. Use the same token for status labels; do
not insert literal spaces or override gaps in individual Copy variants.

`FormSurface` owns the shared field grid and spacing for both approval and draft
editors. Do not recreate the old approval-only container or action-button CSS.
Test examples cover creation, saved fields (including false), zero counts and
editable/reviewed drafts on the development preview page.

Record outcomes use a concise operation status and one horizontal data row.
Saved fields remain authoritative; historical arguments retain a submitted-value
label. New records show requested fields and all populated readable saved fields,
including zero and false defaults; other empty fields are named in one concise
text line, without another table. Explicitly submitted empty values stay visible. Updates
continue to emphasize the requested changes. Reusable read-result styles
now live in `packages/response-ui/styles.css`.

Chart typography follows the shared font, 12px axis/tooltip labels, 13px legend
and 24px donut total. Grid lines are subtle and axis baselines/tick marks are
omitted. Streaming prose must not replay chart entrance animations or reset the
OpenUI error boundary.

## Supporting text and diagnostics

`SupportingText` owns the hierarchy for supplementary copy: 12px muted text,
8px top spacing, 1.6 line height, normal font style. Hosts can set
`--wulin-agent-supporting-size`, `--wulin-agent-supporting-gap`,
`--wulin-agent-supporting-leading` and `--wulin-agent-supporting-style` (including
italic). Use spacing tokens rather than blank paragraphs or field-specific CSS.
Keep essential errors and confirmation guidance at their normal reading size.

Assistant notes remain supplementary original prose. Render matching field/value
tables horizontally only when the host supplies the current record's field labels;
preserve every original cell, markup and the value-column heading as a caption.
Other tables and ambiguous multi-record notes keep their original layout. New
replies should explain reasons, limitations and necessary next steps without
repeating the canonical record row. Notes mount when opened.

Raw JSON also mounts on demand. Measure actual horizontal and vertical overflow;
show Expand only when height is clipped, Collapse while explicitly expanded,
and a horizontal scroll hint without Expand for long lines. Observe resizing and
content changes, preserve keyboard access, and do not guess from character/line
counts. Hosts set `--wulin-agent-diagnostic-max-height` to control the viewport.

## Visual components and asset maintenance

Shared styles only read `--wulin-agent-font`. The engine sets that token to
`var(--wulin-agent-font-family, system-ui, …)`, so a Rails host that does not
provide a face still compiles and renders with the system stack. A host that
wants Inter sets `--wulin-agent-font-family` and serves the face from its own
build. Chinese text stays on the system fallback.

The dummy host pins `@fontsource-variable/inter` at `5.3.0`.
`spec/dummy/script/copy_conversation_font.js` copies the Latin variable file to
a bare filename under `app/assets/fonts` (Propshaft, same as the Material icons)
and writes `_conversation_font.scss` with the `@font-face` rule. Neither
generated file is committed. The presentation also uses source-owned shadcn/ui
primitives. Button, Card, Badge, Input, Select and Tabs adapt the existing
controlled views;
Dialog is exercised on the comparison page. The destructive host confirmation
flow retains its existing dialog behavior. Neither the OpenUI language/schema nor
server draft authorization changes with this visual layer.

- `ui/shadcn`: adapted official MIT source, registry snapshots and hashes in
  `script/shadcn`; no runtime registry fetch. Update with
  `node script/import-shadcn.mjs`, review the diff and preserve license notices.
- `ui/reactbits`: adapted React Bits source (MIT + Commons Clause) for activity
  feedback; snapshots and hashes in `script/reactbits`, no runtime registry
  fetch. Update with `node script/import-reactbits.mjs`. Requires `motion`.
- `ui/activity`, `ui/suggestion`: semantic views (`ActivityStatus`,
  `WorkingIndicator`, `Suggestion`). Replace an implementation there; callers pass host status, labels and
  callbacks only. The OpenUI `FollowUp` component renders as a `Suggestion`.
- `ui/primitives`: receiving-project adapter; schema type parsing, data loading
  and writes stay outside primitives. `ui/theme` places overlays inside the chat root.
- `script/build-ui.mjs`: compile prefixed utilities without Preflight, scope all
  selectors to the engine root and namespace internal properties. Checked-in
  Sass lets hosts use their existing build without Tailwind. The conversation
  face is a host asset, not part of that Sass.
  Run this after component/class changes; versions are pinned in package.json.
- Host semantic colors still come from Wulin's compiled palette and contrast
  checks. Primary/destructive hover fills use host tokens; overlay opacity uses
  scoped CSS color-mix. Runtime requires modern CSS support (Tailwind v4).
- `/wulin_agent/ui_preview`: authenticated development/test page, production 404.
  Both presentations use the same illustrative snapshot and shared local form
  state. Actions are simulated; fixtures never enter the production renderer's
  data selection or submit path. The real chat defaults to the modern primitives.

When extracting a skill, retain the contracts, adapter boundary, scoped style
build and acceptance checks. Supply the receiving project's semantic tokens and
fonts; omit the preview fixtures and Wulin controller names.

## Analysis surfaces

Analysis owns title, concise host scope, source-derived conclusions, one main
view and a lazy Data and scope footer. Use 18px titles, 15px conclusions, 24px
share emphasis/center totals, 13px legend/data and 12px supporting text. Inner
spacing is 16px and the default surface padding is 20px. Structural paragraph
resets use low specificity so component spacing tokens remain authoritative.

OpenUI arranges semantic views within panels. A sibling DataTable/Summary/Scope
for an already displayed Analysis is redundant; explicit alternative Tabs get
independent panels. Informational commentary joins Assistant notes, while host
warnings and warning Notices stay visible. Preserve historical data and cell
values; these layout choices do not reinterpret the stored query or chart policy.

Do not replace an explicit chart with a table because a chat container is narrow.
Composition charts stack above their legend under 560px; bar labels adapt to plot
width. Full method text and exact composition rows remain accessible on demand.
Copy and feedback sit close to the answer, before technical disclosures.

`ResultNotes` groups result limitations in one 12px supporting-text region with
4px internal spacing and a subtle side marker, without separate filled blocks.
Host warnings and historical OpenUI warning notices remain visible; Markdown in
notices uses the shared renderer. Actual partial/unverified fetch coverage retains
an emphasized warning before the data. Do not infer severity from business words.

`EmptyResult` uses a short status, scope and lazy details without a chart card,
heading, empty table or zero-valued summary. Preserve limitations and source
metadata. Copy emits the same empty status instead of a header-only table.
