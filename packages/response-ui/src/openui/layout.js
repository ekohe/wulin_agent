import {componentNamed} from "./contract.js";

// A component that owns its source also discloses that source's details, so a
// panel hides sibling views of it. Alternative tabs get independent panels.
export function ownedSources(nodes = []) {
  const sources = new Set();
  for (const node of nodes) {
    const component = componentNamed(node?.typeName);
    if (component?.owns) sources.add(node.props.source);
    if (component?.inline) for (const source of ownedSources(node.props.children)) sources.add(source);
  }
  return sources;
}
export function panelOrder(nodes = []) {
  if (!ownedSources(nodes).size) return nodes;
  const order = (node) => {
    const value = componentNamed(node?.typeName)?.order ?? 1;
    return typeof value === "function" ? value(node.props) : value;
  };
  return nodes.map((node, index) => ({node, index})).sort((a, b) => order(a.node) - order(b.node) || a.index - b.index).map(({node}) => node);
}
