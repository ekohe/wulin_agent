# Response UI reuse boundary

`packages/response-ui` supplies headless result/form contracts, controlled React
views and an optional OpenUI surface. Wulin's old import paths are compatibility
adapters rather than a second implementation.

```text
Host permissions / providers / HTTP / revisions / persistence
                         ↓
Host message or explicit-envelope adapter + trusted view/control registry
                         ↓
response-ui core / result and controlled form views / optional OpenUI surface
                         ↓
React / Recharts / Markdown / optional OpenUI renderer
```

## Shared and host-owned responsibilities

- Shared: schema/value handling, draft confirmation checks, typed change preview,
  native form defaults, injected design-system bindings, immutable result rendering,
  snapshot export, explicit kind/role registry and bounded historical read adapters.
- Host: data access, measure semantics, authorization and full denominators,
  source registration, live draft loading, approval, expiry, revision checks,
  transactions, idempotency, transport and current-state export reads.
- Wulin-specific: legacy tool-name/approval correlation and assistant-ui message
  selection. New hosts use explicit envelopes instead of copying those heuristics.
- OpenUI-specific: host vocabulary, parser validation, captured reference binding,
  streaming ownership and fallback. The optional surface grants none of these by
  itself.

Sources retain identity while notes stream. A standalone result can transition
once to a completed composition owner; this is different from remounting its chart
on every update. A future single-slot turn renderer may remove that transition.

## Independent host acceptance

An isolated Python/SQLite host that installs the packed tarball (no Wulin source,
Rails, assistant-ui, Wulin theme provider or OpenUI SDK) is kept outside the main
line on the `test/response-host-acceptance` branch. It checks actor-scoped
denominators, exact costs, observed time buckets, empty results and controlled
draft save/validate/confirm/reload behavior. Check out that branch and run
`node script/test-response-host.mjs` to reproduce it. Browser checks complement
these deterministic tests; they do not claim real-model routing.

## Remaining work

The private distribution is suitable for internal integration trials. Complex
association fields, reactive actions/drill-down, further frameworks, complete UI
component type declarations remain future work. Add
average/rate/comparison/fiscal-calendar capabilities only with host-defined
contracts. Publishing or assigning a public compatibility promise is a separate step.

See [package API](../../packages/response-ui/README.md), [contracts](contracts.md)
and [acceptance scenarios](scenarios.md).
