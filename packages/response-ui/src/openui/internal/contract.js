import {createLibrary, defineComponent} from "@openuidev/lang-core";
import {z} from "../schema.js";
import declarations from "../generated/contracts.js";
import {sourceKinds} from "../sources.js";

export {sourceKinds};

export const LIBRARY_ID = "wulin-ui";
export const OPENUI_VERSION = "1.1.0";

// Where a component sits once a panel has an owning component. A contract
// names its tier; the numbers live here so the tiers keep their relative order.
export const tiers = Object.freeze({alert: 0, data: 1, prose: 2, actions: 3});

// Components live in ../containers and ../components, one folder each. A contract
// declares:
//   root     the one component a program starts from
//   slot     where the component may be placed; containers name the slots
//            their children accept through props(slot)
//   source   the source kind it reads; primary when it makes that source visible
//   shows    what it displays of its source, matched against sourceKinds.needs
//   owns     it already includes its source's summary, scope and rows
//   inline   its children belong to the enclosing panel
//   order    its tier among siblings once a panel has an owning component
//   note     assistant-authored text it carries
//   check    a property rule against the bound source
//   host     each host supplies its interaction (see createResponseLibrary)
function checked(component) {
  const {name, source, order} = component;
  if (source && !Object.hasOwn(sourceKinds, source)) throw new TypeError(`${name} reads an unknown source kind: ${source}`);
  if (typeof order === "string" && !Object.hasOwn(tiers, order)) throw new TypeError(`${name} has an unknown order: ${order}`);
  return Object.freeze(component);
}
const roots = declarations.filter((component) => component.root);
if (roots.length !== 1) throw new TypeError(`Exactly one component must be the root; found ${roots.map((root) => root.name).join(", ") || "none"}.`);
// The root leads the prompt; the rest keep their folder order.
export const components = Object.freeze([...roots, ...declarations.filter((component) => !component.root)].map(checked));
const ROOT = roots[0].name;

const declared = Object.freeze(Object.fromEntries(components.map((component) => [component.name, component])));
export const componentNamed = (name) => Object.hasOwn(declared, name) ? declared[name] : null;

export function createUILibrary(renderers = {}) {
  const defined = new Map();
  const define = ({name, description, props}) => {
    if (!defined.has(name)) defined.set(name, defineComponent({name, description, props: props(slot), component: renderers[name] || (() => null)}));
    return defined.get(name);
  };
  const members = (name) => {
    const refs = components.filter((component) => component.slot === name).map((component) => define(component).ref);
    return refs.length === 1 ? refs[0] : z.union(refs);
  };
  const slots = new Map();
  const part = (name) => slots.get(name) || slots.set(name, members(name)).get(name);
  function slot(...names) {
    return names.length === 1 ? part(names[0]) : z.union(names.map(part));
  }
  return createLibrary({id: LIBRARY_ID, root: ROOT, components: components.map(define)});
}

export const contractLibrary = createUILibrary();
