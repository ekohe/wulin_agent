# OpenUI vocabulary

What you edit:

- `containers/<Name>/` — a layout container (`contract.js`, `render.jsx`)
- `components/<Name>/` — a content component (`contract.js`, optional `render.jsx`)
- `sources.js` — the source kinds a component may read

What a folder may import: `../../schema.js` from a contract, `../../kit.jsx` or a
package from a renderer, and files in its own folder.

What you do not edit: `generated/` (written by `bin/test-js`), `internal/` (the
library), `schema.js` and `kit.jsx` (the stable surface for folders), and the
entries `index.js` and `contract-entry.js`.

The Rails host restyles a component with one file named after it in
`app/javascript/wulin_agent/openui/renderers/`.

After a change, run `bin/test-js` and commit the regenerated files. All
extension points: `docs/intelligent-ui/extending.md`.
