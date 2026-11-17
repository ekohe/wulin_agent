# Extending the chat UI

Each extension is new files in one place, followed by `bin/test-js` and a commit
of the regenerated files. No existing file needs editing unless noted.

| You want to | Add | Details |
| --- | --- | --- |
| Give the model a new component | `packages/response-ui/src/openui/components/<Name>/` (`containers/<Name>/` if it holds other components) with `contract.js` and `render.jsx` | [Adding a component](#adding-a-component) |
| Restyle a component in the Rails host | `app/javascript/wulin_agent/openui/renderers/<Name>.jsx` | [Adding a component](#adding-a-component) |
| Use a shadcn/ui or React Bits component | `node script/vendor.mjs add <source> <Name>`, then expose it from a semantic view in `app/javascript/wulin_agent/ui/` | [Vendored components](#vendored-components) |
| Let components read a new kind of host result | An entry in `packages/response-ui/src/openui/sources.js` and its standalone view in `app/javascript/wulin_agent/components/resultViews.jsx` | [Adding a source kind](#adding-a-source-kind) |

The table adds to the shared package, so every host gets the component. Another
host adds components only for itself with the same folders in its own project
and `response-ui openui build`; see
[Host components](../../packages/response-ui/README.md#host-components).

## Layers

```text
OpenUI component  model vocabulary: contract.js (what the model may write) + render.jsx (default look)
host renderer     Rails look for one component: openui/renderers/<Name>.jsx
semantic view     ui/primitives, ui/activity, ui/suggestion: Button, Tabs, Suggestion…
vendored source   ui/vendor/shadcn, ui/vendor/reactbits: generated, never edited
```

Each layer uses only the one below it. Host renderers and other components use
semantic views, never `ui/vendor` (`spec/javascript/uiLayers.test.js`); a visual
swap then changes one semantic view. The model sees only contracts, never the
visual layers.

## Where things live

The OpenUI vocabulary lives in `packages/response-ui/src/openui`:

| Path | Who edits it | Holds |
| --- | --- | --- |
| `containers/<Name>/` | You | One layout container: `contract.js` and `render.jsx` |
| `components/<Name>/` | You | One content component: `contract.js` and optional `render.jsx` |
| `sources.js` | You | The source kinds: host results a component may read |
| `schema.js`, `kit.jsx` | No one | The only imports a folder may use; stable for components |
| `generated/` | `bin/test-js` | Indexes of the folders; never edited by hand |
| `internal/` | Library maintainers | Registry, slots, tiers, layout, validation and host binding |
| `index.js`, `contract-entry.js` | No one | The entries hosts import (the latter without React) |

## Adding a component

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

## Adding a source kind

Add one entry to `sourceKinds` in `sources.js` (the result `display`, its
validator and what a composition must show), return that `display` from a host tool, and add its
standalone view to `app/javascript/wulin_agent/components/resultViews.jsx`. No
Ruby change is needed: the runner reads the accepted displays from the generated
manifest.

## Vendored components

```sh
node script/vendor.mjs add shadcn accordion      # shadcn/ui registry name (new-york)
node script/vendor.mjs add reactbits SpotlightCard  # reactbits.dev component name
```

`add` saves the registry item to `script/vendor/<source>/<Name>/snapshot.json`,
fetches the shadcn components it builds on, regenerates `ui/vendor/<source>`,
recompiles the scoped utility styles and lists any npm package still missing
from `package.json`. Add those packages with exact versions, then run
`spec/dummy/bin/build-assets`.

Local changes go in `script/vendor/<source>/<Name>/adapt.mjs`, a default export
that takes and returns the generated code; use `replace` and `replaceFirst` from
`script/vendor/replace.mjs` so an upstream change fails instead of silently not
applying. Run `node script/vendor.mjs` after editing one. CI regenerates
everything and rejects a hand-edited generated file.

- shadcn/ui (MIT): converted to JavaScript with the `wui:` utility prefix and
  host hover colors. Only single-file components are supported.
- React Bits (MIT + Commons Clause): its CSS moves into the scoped
  `_reactbits.generated.scss`. Use it only in this host, never in
  `packages/response-ui`, and never redistribute it on its own.
