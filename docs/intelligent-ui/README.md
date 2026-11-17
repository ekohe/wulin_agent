# Intelligent chat responses

Wulin Agent supports Markdown, grid results, trusted analytical charts and durable
edit drafts. Thesys OpenUI 1.1.0 is an optional layout adapter over these host-owned
contracts. The dummy opts in; other hosts default to `config.openui_enabled = false`.

## User-facing behavior

- Ranking requests use bars by default; eligible composition requests can use
  donuts with an explicit full denominator and Others.
- Analysis includes source-derived conclusions, readable values and one data/scope
  disclosure. Explicit chart requests cannot be replaced by a metric-only layout.
- Drafts support save, field validation, before/after review, confirmation,
  cancellation, expiry and reload. Further edits require validation again.
- Successful built-in create/update/delete tools supply a structured operation
  receipt and, for create/update, an authorized saved-record snapshot when readable.
  A failed host operation never produces a success receipt. Snapshot read failure
  remains separate from write failure.
- A conversation turn has one execution-details area. Original assistant prose
  remains available separately from the authoritative result.
- Copy exports trusted data; Copy saved draft reads current owned state
  at click time. It deliberately excludes unsaved local edits and old model claims.

## Architecture and development

| Document | Scope |
| --- | --- |
| [Question acceptance](scenarios.md) | Business scenarios, expected answers and capability gaps |
| [Chart selection](charts.md) | Ranking, time series, composition, coverage and fallback rules |
| [Response contracts](contracts.md) | Roles, result selection, saved snapshots, filters and export |
| [OpenUI adapter](openui.md) | Component versions, validation, streaming, generated artifacts and deployment |
| [Edit drafts](edit-drafts.md) | Host adapter API, revision checks, validation and transaction guarantees |
| [Extending the chat UI](extending.md) | Where to add OpenUI components, host renderers and source kinds |
| [Presentation styleguide](styleguide.md) | Typography, density, shared forms and diagnostic disclosures |
| [Package reuse](reuse.md) | Portable rendering boundary and remaining integration work |

Business queries, field rules, authorization and record writes remain in host
adapters. Components do not infer customer/product rules or currency from labels.

The Sass entry point lists the cascade order of independent theme, shell,
conversation, form, composer, data, dialog and result modules. Existing color
contrast checks still apply. Hosts can override presentation tokens.

```sh
bin/test-js
bundle exec rspec
bundle exec standardrb
```

Rebuild dummy assets after copying the updated gem workspace; restart Rails after
changing required Ruby modules. `spec/dummy/bin/build-assets` performs clean builds.

## Dummy workflows

After the repository setup, migrate and seed the development database from
`spec/dummy` using `bundle exec rails db:migrate db:seed`, then start
`bundle exec rails server -b 127.0.0.1 -p 3000`. Seeding restores the known demo
records and may reset edits to them; it is an explicit development setup action.

The Demo Customers, Demo Positions and Demo Bookings grids provide synthetic
business data. Try “give me the top 5 customers buying commentary positions” for
a ranking, add “percentage” for a composition, or specify a date range. The host
adapter defines confirmed commentary purchases and defaults to quantity over all
available dates; the generic engine does not hardcode those business rules.
Use the [draft adapter workflow](edit-drafts.md) to prepare and review customer
changes, and `/wulin_agent/ui_preview` for fixtures that do not write records.

## Acceptance and remaining work

Regression covers exact approval-call correlation, current-state draft export,
source-bound conclusions, mixed explanations, old-layout replay, one result owner
across approval continuations, host receipts and theme contrast. Tests include a
non-customer equipment fixture to check that presentation does not depend on BSS.

Natural-language intent matching is not mechanically guaranteed: a model can still
propose an unrequested field. Keep proposed changes explicit, require host review
before commit, and evaluate expected fields/tool counts against natural prompts.
The per-turn cache prevents identical draft preparation; it is not semantic
validation of the user's request.

See [package reuse and remaining work](reuse.md#remaining-work) for the next delivery
steps. Historical plans and local run transcripts are kept in Git history rather
than duplicated beside current documentation.
