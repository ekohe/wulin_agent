# OpenUI layout containers

Each folder is one layout container: a component whose props hold other
components. The folder name is its name. Content components live in
`../components`; both follow the same rules.

- `contract.js` (required): `props` receives `slot` and names the slots its
  children accept, e.g. `(slot) => z.object({children: z.array(slot("content"))})`.
  Give it its own `slot` when another container may hold it. Exactly one
  container is the `root`. Import only from `../../schema.js`.
- `render.jsx` (required for a container): draw the children with
  `renderNode`, inside `Panel` from `../../kit.jsx` when they form one panel.

Run `bin/test-js` afterwards and commit the regenerated `../generated` and
`lib/wulin_agent/openui` files with the folder. Fields: "Adding a component" in
`docs/intelligent-ui/openui.md`.
