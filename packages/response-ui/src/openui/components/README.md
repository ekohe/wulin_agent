# OpenUI components

Each folder is one content component the model can use; the folder name is its
name. Layout containers that hold other components live in `../containers`
and follow the same rules. Adding or changing one touches only its folder.

- `contract.js` (required) tells the model when and how to use it. Import only
  from `../../schema.js`: the server validator is bundled from these files.
- `render.jsx` (optional) is the default renderer. Import from `../../kit.jsx`.
  A contract with `host: true` may omit it; each host then supplies it.

Run `bin/test-js` afterwards and commit the regenerated `../generated` and
`lib/wulin_agent/openui` files with the folder. Fields: "Adding a component" in
`docs/intelligent-ui/openui.md`.
