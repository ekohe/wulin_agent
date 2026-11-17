# Analysis results

The host defines business measures, filters, units and authorized execution. The
agent selects tools and resolves ambiguous requests. `AnalysisResult` chooses a
compatible presentation from the canonical dataset; the renderer displays that
persisted decision without changing its scope or inventing totals. OpenUI composes
result references rather than calculating or choosing business metrics.

## Chart selection

Explicit table/text requests take precedence. Chart preferences are honored only
when compatible with the dataset; alternatives carry a reason. Automatic choices
use analytical task and data shape, not business names or prompt keyword matching.

| Task or data shape | Default | Conditions and fallback |
| --- | --- | --- |
| Category comparison or ranking | Horizontal bar | Comparable measure and stable entity IDs; Top N alone does not imply shares |
| Change over time | Line | Declared calendar/grain/timezone; missing internal buckets fall back to a table rather than connecting unknown periods |
| Share of a whole | Donut | Complete additive partition; auto uses donut for at most five parts, otherwise bars |
| Explicit donut | Donut | At most six parts including Others; excessive parts use bars |
| Explicit pie | Pie | Complete selection with at most five parts; incomplete partition uses a table |
| Exact rows | Table | Preserve requested columns and entity identity |
| One count | Metric | Use the matching total and actual filters, not a fetched roster |
| Empty data | Table/empty state | Keep the requested scope; do not silently query all dates |
| More than 20 selected categories | Table | Avoid an unreadable chart |

These limits are implemented by `lib/wulin_agent/analysis_result.rb`. New policy
changes must update server selection, client validation and historical replay
tests together.

## Composition and denominator

A valid whole requires host-declared `measure.additive: true`,
`measure.partitioned: true`, `scope.coverage: complete`, non-negative values and
a positive total. Completeness is relative to the actual filtered scope. Positive
values alone do not establish disjoint or exhaustive groups. Averages, rates,
overlapping populations and unverified distinct counts cannot be summed into a
whole without a suitable host-defined measure.

`presentation.composition` persists the matching-scope denominator and exact
entity/remainder parts. Top N selects entities before display; the denominator
still includes every matching group. Others is computed from omitted groups in
the same snapshot, with a collision-safe ID and explicit group count. The client
verifies parts and shares against that snapshot; it does not renormalize a subset
to 100% or regroup points to fit a color palette.

## Source and audience

`analyze_grid` provides bounded grouped counts through authorized grid dispatch:
at most 5,000 records, with checked pagination/IDs and a PostgreSQL repeatable-read
snapshot. It is not a generic business aggregate or join engine. Hosts register
semantic reports through `extra_tool_builders` and return `AnalysisResult.build`
payloads for revenue, purchases or other domain measures.

Keep stable IDs separate from display labels. Record actual source, filters,
coverage, units/currency, temporal buckets and missing-value handling. Persist
small analytical results for replay without querying today's database.

Audience and purpose guide labels, density and optional detail views. Executives
may prefer a concise summary with a chart; operational readers may need exact
rows and units. These are explicit presentation choices, not automatic profiles
inferred from names or job titles. They cannot change permissions, remove material
caveats or turn incomplete coverage into a verified whole.

## Source and temporal boundaries

The raw `render_chart` tool is removed from the registry; models cannot submit
computed points or bypass provider-supported aggregation through that API.
`ResponsePolicy` stamps the executing tool as provenance independently of OpenUI.
Historical raw charts remain snapshots without retroactively acquiring that stamp.
This does not prove that natural-language routing chose the correct provider or
filters: query-quality evaluation is still required.

New temporal results declare a Gregorian calendar, day/month grain, explicit
timezone, requested date interval and observed-only missing-period policy.
Fetch completeness and reporting completeness are separate. Unknown months are
omitted, never filled with zeros or declared complete from row extents. Internal
gaps use a table fallback instead of a misleading continuous line. Boundary
months retain the user's exact filter and carry a visible warning. Timestamp
values without UTC offsets require a host provider rather than guessing a
formatted date. Zero filling, certified completeness, fiscal calendars and
cross-period baselines remain explicit future extensions.

## Acceptance

A valid chart payload is only one acceptance layer. Evaluate the requested
measure and scope, authorized provider execution, stored snapshot, visible
answer and copied result together. Presentation must never turn a different
aggregate into a plausible-looking answer.

### Questions and expected answers

| Question or scenario | Expected behavior | Current boundary |
| --- | --- | --- |
| Top N by a declared quantity | Ranked comparable values and stable entity IDs; show selection limits | Host report supports the demo purchase quantity; generic grid analysis counts rows only |
| Top N as percentages | Same filtered denominator before Top N, plus exact Others and a share column in data/export | Requires complete additive partition; excessive slices fall back with a reason |
| Only a table | One table with units and scope; no hidden chart drawn as the primary answer | Supported presentation preference; alternate Tabs are explicit layout choices |
| No matches for an explicit period | Empty/zero result within that period; no unrequested all-time retry | Host date parameters and declared retry-scope guard are required |
| Revenue, including fractional amounts | Exact host aggregation, validated numeric chart boundary, consistent unit and precision | Editable/record monetary values remain exact text; unsafe chart values fail closed |
| Same-name customers | Preserve entity identity in query, chart, table and export | Stable IDs and duplicate-label disambiguation exist |
| Average, rate or distinct customers | Use the declared host aggregate and grain; no sum-of-averages or overlapping Others | Generic weighted/nonadditive aggregation is not implemented |
| Monthly purchased quantity | Group the quantity measure by a declared calendar/timezone | The demo host supports day/month quantity and revenue with observed-only buckets; generic grid analysis still counts records only |
| Month-over-month/year-over-year | Two aligned periods, calendar and baseline rules; define zero-baseline behavior | Needs a host comparison provider; do not infer a delta from unrelated snapshots |
| Refunds, returns or negative revenue | State gross/net definition; preserve negative values, choose bars/table when shares are invalid | Host owns status/sign semantics; meaningful-whole validation rejects negative shares |
| Mixed currencies or units | Separate groups or apply an explicitly defined conversion/date; never silently sum | Demo revenue rejects mixed currencies; no exchange-rate provider is supplied |
| Tenant- or row-restricted report | Scope both selected rows and denominator to the actor's authorization | Generic reads use host dispatch; the demo business report is admin-only, not a production tenant adapter |
| Analyze and then edit a selected entity | Retain stable identity and prepare a host-owned review form; writes require explicit confirmation | Draft lifecycle exists; chart selection/drill-down/action wiring is future work |
| Late data changes or historical replay | Label the original snapshot and its as-of time; refresh only on request | Inline snapshots replay without a live requery; refresh/staleness policy needs host requirements |

### Presentation

A source owns one primary analytical view per visible panel. Details are lazy;
explicit alternative Tabs retain separate chart/table views. Warnings and partial
coverage stay visible. Short host-authored `scope.summary` can sit under the title;
full methodology stays in Data and scope. Older snapshots fall back to their
original description rather than guessing a short summary from prose.

Chart and legend are one visual unit. Narrow containers stack composition views
and preserve the chart. Copied tables include shares and Others once, using the
same canonical data. Model-authored commentary is supplementary; it does not own
facts, units, warnings or the denominator.

### Checks

Check ranking versus composition; explicit table/text; invalid categorical line;
Top N plus Others; same-name entities; missing versus zero values; negative/zero
or unknown totals; filtered empty results; mixed currencies; and historical replay.
Use natural prompts in model evaluations as well as deterministic provider tests:
a valid chart contract alone does not prove the agent chose the intended tool,
measure or date range.
