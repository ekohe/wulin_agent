import {createParser} from "@openuidev/lang-core";
import {contractLibrary, componentNamed, sourceKinds, LIBRARY_ID} from "./contract.js";

const parser = createParser(contractLibrary.toJSONSchema(), contractLibrary.root);
const kindOf = (source) => Object.values(sourceKinds).find((kind) => kind.display === source?.display);
const inspections = new WeakMap();

export function inspectProgram(ui, sources, {streaming = false} = {}) {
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
        const key = `${value.typeName}:${id}:${value.props.metric || ""}`;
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

export function inspectPresentation(result) {
  if (result?.display !== "openui" || result.version !== 1 || result.library !== LIBRARY_ID || result.streaming)
    return {valid: false, refs: []};
  const cached = inspections.get(result);
  if (cached?.ui === result.ui && cached.sources === result.sources) return cached.inspection;
  const inspection = inspectProgram(result.ui, result.sources);
  inspections.set(result, {ui: result.ui, sources: result.sources, inspection});
  return inspection;
}
