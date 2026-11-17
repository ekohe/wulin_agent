shadcn/ui components are adapted from the official new-york registry under the
MIT license (LICENSE-shadcn). Checked-in snapshots, source URLs and SHA-256 hashes
live in script/shadcn. Run node script/import-shadcn.mjs to reproduce adaptation.

Local adaptations: JavaScript, wui utility prefix, no animation dependency,
polymorphic Card, root-scoped portals and host contrast-tested hover colors.
Tailwind internal properties are namespaced by build-ui.mjs. These are presentation primitives;
OpenUI contracts, authorization and draft mutations remain host controlled.
