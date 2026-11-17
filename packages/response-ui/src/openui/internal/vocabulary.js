import {createLibrary, createParser, defineComponent} from "@openuidev/lang-core";
import {z} from "../schema.js";
import builtins from "../generated/contracts.js";
import {sourceKinds as builtinSources} from "../sources.js";

export const LIBRARY_ID = "wulin-ui";
export const OPENUI_VERSION = "1.1.0";

// Where a component sits once a panel has an owning component. A contract
// names its tier; the numbers live here so the tiers keep their relative order.
export const tiers = Object.freeze({alert: 0, data: 1, prose: 2, actions: 3});

// The components and source kinds the model may use: the package's own plus a
// host's. A host component replaces a built-in of the same name. Each contract
// field is described under "Adding a component" in docs/intelligent-ui/extending.md.
export function createVocabulary({components: hostComponents = [], sources: hostSources = {}} = {}) {
  const sourceKinds = Object.freeze({...builtinSources, ...hostSources});
  const byName = new Map(builtins.map((component) => [component.name, component]));
  for (const component of hostComponents) byName.set(component.name, component);
  const declarations = [...byName.values()];

  for (const {name, source, order} of declarations) {
    if (source && !Object.hasOwn(sourceKinds, source)) throw new TypeError(`${name} reads an unknown source kind: ${source}`);
    if (typeof order === "string" && !Object.hasOwn(tiers, order)) throw new TypeError(`${name} has an unknown order: ${order}`);
  }
  const roots = declarations.filter((component) => component.root);
  if (roots.length !== 1) throw new TypeError(`Exactly one component must be the root; found ${roots.map((root) => root.name).join(", ") || "none"}.`);
  // The root leads the prompt; the rest keep their declaration order.
  const components = Object.freeze([...roots, ...declarations.filter((component) => !component.root)].map(Object.freeze));
  const declared = new Map(components.map((component) => [component.name, component]));
  const componentNamed = (name) => declared.get(name) || null;
  const kindOf = (source) => Object.values(sourceKinds).find((kind) => kind.display === source?.display);

  function library(renderers = {}) {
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
    return createLibrary({id: LIBRARY_ID, root: roots[0].name, components: components.map(define)});
  }

  const contractLibrary = library();
  const parser = createParser(contractLibrary.toJSONSchema(), contractLibrary.root);

  function inspectProgram(ui, sources, {streaming = false} = {}) {
    const errors = [];
    if (typeof ui !== "string" || ui.length > 16000 || !sources || typeof sources !== "object" || Array.isArray(sources)) {
      return {valid: false, errors: ["Invalid UI program or source manifest."], refs: []};
    }
    try {
      const parsed = parser.parse(ui);
      if (!streaming && !Object.keys(sources).length) errors.push("A composition needs a trusted result reference.");
      if (!parsed.root || parsed.root.typeName !== contractLibrary.root) errors.push(`The UI must have a ${contractLibrary.root} root.`);
      if (!streaming && (parsed.meta.incomplete || parsed.meta.unresolved.length || parsed.meta.orphaned.length))
        errors.push("Incomplete, unresolved or unused UI statements.");
      if (!streaming) for (const error of parsed.meta.errors) errors.push(error.message);
      if (parsed.queryStatements.length || parsed.mutationStatements.length || Object.keys(parsed.stateDeclarations).length || parsed.rootExpression)
        errors.push("Queries, mutations and dynamic expressions are not enabled in this library version.");
      const refs = new Set(), covered = new Set(), occurrences = new Set();
      const views = [], notes = [];
      let count = 0;
      function visit(value) {
        if (!value || typeof value !== "object") return;
        if (++count > 300) throw new Error("UI exceeds the supported size.");
        if (Array.isArray(value)) {
          value.forEach(visit);
          return;
        }
        if (value.type !== "element") return;
        const component = componentNamed(value.typeName);
        const note = value.props && component?.note?.(value.props);
        if (typeof note === "string") notes.push(note);
        if (streaming && value.partial) return;
        if (value.hasDynamicProps !== false || value.partial) errors.push("Only complete static component properties are supported.");
        if (component?.source) {
          const id = value.props.source;
          views.push({type: value.typeName, source: id});
          const source = Object.hasOwn(sources, id) ? sources[id] : null;
          if (!sourceKinds[component.source].validate(source)) errors.push(`Missing or incompatible source: ${id}.`);
          const problem = component.check?.(value.props, source);
          if (problem) errors.push(problem);
          if (component.primary) covered.add(id);
          // The same component with the same properties shows the same thing twice.
          const key = `${value.typeName}(${JSON.stringify(value.props)})`;
          if (occurrences.has(key)) errors.push(`Duplicate presentation: ${key}.`);
          occurrences.add(key);
          refs.add(id);
        }
        Object.values(value.props).forEach(visit);
      }
      visit(parsed.root);
      if (!streaming)
        for (const [id, source] of Object.entries(sources)) {
          if (!refs.has(id) || !covered.has(id)) errors.push(`Source ${id} needs a visible data or editor component.`);
          const shown = new Set(views.filter((view) => view.source === id).flatMap((view) => componentNamed(view.type).shows || []));
          for (const need of kindOf(source)?.needs(source) || []) if (!shown.has(need.show)) errors.push(need.error(id));
        }
      return {valid: errors.length === 0, errors: [...new Set(errors)].slice(0, 8), refs: [...refs], views, notes};
    } catch (e) {
      return {valid: false, errors: [e.message], refs: []};
    }
  }

  const inspections = new WeakMap();
  function inspectPresentation(result) {
    if (result?.display !== "openui" || result.version !== 1 || result.library !== LIBRARY_ID || result.streaming)
      return {valid: false, refs: []};
    const cached = inspections.get(result);
    if (cached?.ui === result.ui && cached.sources === result.sources) return cached.inspection;
    const inspection = inspectProgram(result.ui, result.sources);
    inspections.set(result, {ui: result.ui, sources: result.sources, inspection});
    return inspection;
  }

  return Object.freeze({
    components, componentNamed, sourceKinds, library, contractLibrary, inspectProgram, inspectPresentation,
    prompt: (preamble) => contractLibrary.prompt({preamble}),
    manifest: () => ({library: LIBRARY_ID, runtime_version: OPENUI_VERSION,
      source_kinds: Object.keys(sourceKinds), source_displays: Object.values(sourceKinds).map((kind) => kind.display)}),
  });
}

// The package's own vocabulary, for hosts that add no components.
export const defaultVocabulary = createVocabulary();
export const {components, componentNamed, sourceKinds, contractLibrary, inspectProgram, inspectPresentation} = defaultVocabulary;
