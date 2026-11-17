shadcn/ui components are adapted from the official new-york registry under the
MIT license (LICENSE-shadcn). Checked-in snapshots, source URLs and SHA-256 hashes
live in script/shadcn. Run node script/import-shadcn.mjs to reproduce adaptation.

Local adaptations: JavaScript, wui utility prefix, no animation dependency,
polymorphic Card, root-scoped portals and host contrast-tested hover colors.
Tailwind internal properties are namespaced by build-ui.mjs. These are presentation primitives;
OpenUI contracts, authorization and draft mutations remain host controlled.

React Bits components are adapted from the free registry under MIT + Commons
Clause (LICENSE-reactbits): use inside this product is permitted; do not sell or
redistribute the components on their own or as a bundle. Checked-in snapshots,
source URLs and SHA-256 hashes live in script/reactbits. Run
node script/import-reactbits.mjs to reproduce adaptation.

Local adaptations: no stylesheet import (styles compile into the scoped
`_reactbits.generated.scss`), host-supplied labels and theme colors. They bind
only through `ui/activity` and `ui/suggestion`; chat components and the OpenUI contract never name them.
