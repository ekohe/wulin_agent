# Chart selection and data truth

The host defines business measures, filters, units and authorized execution. The
agent selects tools and resolves ambiguous requests. `AnalysisResult` chooses a
compatible presentation from the canonical dataset; the renderer displays that
persisted decision without changing its scope or inventing totals. OpenUI composes
result references rather than calculating or choosing business metrics.

## Current selection policy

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

These limits are implemented by `lib/wulin_agent/analysis_result.rb`. The raw
`render_chart` tool is retired: models cannot submit point values. Historical
chart snapshots remain readable without being promoted to verified aggregates.
New policy changes must update server selection,
client validation and historical replay tests together.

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

## Acceptance

Check ranking versus composition; explicit table/text; invalid categorical line;
Top N plus Others; same-name entities; missing versus zero values; negative/zero
or unknown totals; filtered empty results; mixed currencies; and historical replay.
Use natural prompts in model evaluations as well as deterministic provider tests:
a valid chart contract alone does not prove the agent chose the intended tool,
measure or date range. See [response contracts](contracts.md) and
[visual standards](styleguide.md) for selection/export and typography boundaries.
