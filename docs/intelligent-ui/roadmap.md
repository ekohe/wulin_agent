# Roadmap and known limitations

## Known limitations

- Natural-language intent matching is not mechanically guaranteed: a model can
  still propose an unrequested field or pick a different provider. Keep proposed
  changes explicit, require host review before commit, and evaluate expected
  fields and tool counts against natural prompts. The per-turn draft cache
  prevents identical preparation; it does not validate the request semantically.
- Edit drafts guarantee atomic submission only when the draft and business
  records share one Active Record connection. There is no draft retention
  cleanup job.
- `analyze_grid` counts rows; business aggregates come from host report
  providers.

## Next work for hosts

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

## Package and integration

- Independent input collection, association lookup and remote submission need
  separate host adapters.
- Complex association fields, reactive actions and drill-down, further framework
  bindings and complete UI component type declarations remain future work. Add
  average, rate, comparison and fiscal-calendar capabilities only with
  host-defined contracts.
- `packages/response-ui` is private and suitable for internal integration
  trials. Before publishing it or promising compatibility, add an independent
  non-Rails host acceptance suite; none is maintained on the main line.
