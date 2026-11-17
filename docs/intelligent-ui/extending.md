# Extending the chat UI

Each extension is new files in one place, followed by `bin/test-js` and a commit
of the regenerated files. No existing file needs editing.

| You want to | Add | Details |
| --- | --- | --- |
| Give the model a new component | `packages/response-ui/src/openui/components/<Name>/` (`containers/<Name>/` if it holds other components) with `contract.js` and `render.jsx` | [Adding a component](openui.md#adding-a-component) |
| Restyle a component in the Rails host | `app/javascript/wulin_agent/openui/renderers/<Name>.jsx` | [Adding a component](openui.md#adding-a-component) |
| Let components read a new kind of host result | An entry in `packages/response-ui/src/openui/sources.js` and its standalone view in `app/javascript/wulin_agent/components/resultViews.jsx` | [Adding a source kind](openui.md#adding-a-source-kind) |

## Layers

```text
OpenUI component  model vocabulary: contract.js (what the model may write) + render.jsx (default look)
host renderer     Rails look for one component: openui/renderers/<Name>.jsx
```

The model sees only contracts. A host renderer changes how one component looks
in this host; the contract, and every other host, stay as they are.
