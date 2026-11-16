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

## Documents

| Read | When you want to |
| --- | --- |
| [Extending the chat UI](extending.md) | Add an OpenUI component, restyle one in the Rails host, use a shadcn/React Bits component or add a source kind |
| [Roadmap](roadmap.md) | Know what is missing and the known limitations |
| [Response selection](architecture/responses.md) | Understand which tool result answers a turn, saved snapshots, filters and export |
| [Analysis results](architecture/analysis.md) | Change chart selection, denominators or time scope, or check analytical answers |
| [OpenUI runtime](architecture/openui.md) | Understand composition, validation, streaming and deployment |
| [Edit drafts](architecture/edit-drafts.md) | Implement a host adapter for reviewable record edits |
| [Presentation](architecture/presentation.md) | Follow typography, density and visual asset rules |
| [Response UI package](../../packages/response-ui/README.md) | Reuse the views elsewhere; the shared and host-owned boundary |
| [Chat delivery](architecture/chat-delivery.md) | Deliver turns from a host chat to the shared response UI |
| [Chat starter](../../templates/chat-starter/README.md) | Start a new host chat from the template, generator and host adapters |

Business queries, field rules, authorization and record writes remain in host
adapters. Components do not infer customer/product rules or currency from labels.

## Development

```sh
bin/test-js
bundle exec rspec
bundle exec standardrb
```

Rebuild dummy assets after copying the updated gem workspace; restart Rails after
changing required Ruby modules. `spec/dummy/bin/build-assets` performs clean builds.

### Dummy workflows

After the repository setup, migrate and seed the development database from
`spec/dummy` using `bundle exec rails db:migrate db:seed`, then start
`bundle exec rails server -b 127.0.0.1 -p 3000`. Seeding restores the known demo
records and may reset edits to them; it is an explicit development setup action.

The Demo Customers, Demo Positions and Demo Bookings grids provide synthetic
business data. Try “give me the top 5 customers buying commentary positions” for
a ranking, add “percentage” for a composition, or specify a date range. The host
adapter defines confirmed commentary purchases and defaults to quantity over all
available dates; the generic engine does not hardcode those business rules.
Use the [draft adapter workflow](architecture/edit-drafts.md) to prepare and
review customer changes, and `/wulin_agent/ui_preview` for fixtures that do not write records.
