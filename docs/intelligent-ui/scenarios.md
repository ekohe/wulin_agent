# Analytical question acceptance

A valid chart payload is only one acceptance layer. Evaluate the requested
measure and scope, authorized provider execution, stored snapshot, visible
answer and copied result together. Presentation must never turn a different
aggregate into a plausible-looking answer.

## Current capabilities and expected answers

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

## Presentation acceptance

A source owns one primary analytical view per visible panel. Details are lazy;
explicit alternative Tabs retain separate chart/table views. Warnings and partial
coverage stay visible. Short host-authored `scope.summary` can sit under the title;
full methodology stays in Data and scope. Older snapshots fall back to their
original description rather than guessing a short summary from prose.

Chart and legend are one visual unit. Narrow containers stack composition views
and preserve the chart. Copied tables include shares and Others once, using the
same canonical data. Model-authored commentary is supplementary; it does not own
facts, units, warnings or the denominator.

## Priorities for future hosts

1. **Semantic capability contracts:** declare measure definitions, supported
   dimensions, grain, filters, units and defaults. Test natural-language routing
   against those definitions; tool existence alone does not establish a match.
2. **Query quality:** compare actual filters, returned IDs, metric, totals and tool
   counts with expected outcomes. Cover empty periods, duplicates, pagination,
   authorization and changed data before measuring visual polish.
3. **Temporal and comparative analytics:** adapt explicit time-series providers
   for each host and add comparison providers before claiming change support.
   Distinguish zero from missing/unobserved periods; never infer complete coverage
   from the earliest/latest returned row. Missing months need an explicit host
   calendar and completeness policy before filling gaps or excluding periods.
4. **Structured multi-series and locale metadata:** the v1 analytical dataset has
   one dimension and one measure. Multiple measures/axes, unit conversion and
   consistent currency/locale validation need a versioned contract extension.
5. **Interaction and scale:** protected dataset references, drill-down, reactive
   filters and analysis-to-form actions require capability/authorization rules,
   retention and revision semantics rather than arbitrary browser queries.

## Enforced source and temporal boundaries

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

Use a second host with different fields and measures before packaging a reusable
skill. See [reuse](reuse.md), [chart policy](charts.md) and [response contracts](contracts.md).
