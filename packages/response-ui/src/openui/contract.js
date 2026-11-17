import {createLibrary, defineComponent} from "@openuidev/lang-core";
import {z} from "zod/v4";
import {isAnalysisResult} from "../analysisResult.js";
import {isEditDraft} from "../draft.js";

export const LIBRARY_ID = "wulin-ui";
export const OPENUI_VERSION = "1.1.0";

// A source kind is a host result the model may reference but never author.
// `needs` names what a composition must show for a given result.
export const sourceKinds = Object.freeze({
  analysis: {
    display: "analysis",
    validate: isAnalysisResult,
    needs: (source) => [
      ["bar", "line", "pie", "donut"].includes(source?.presentation?.requested) &&
        {show: "chart", error: (id) => `Source ${id} has an explicit chart request; include its Analysis view.`},
      source?.presentation?.task === "ranking" && source?.dataset?.rows?.length > 1 &&
        {show: "rows", error: (id) => `Source ${id} is a ranking; show its selected rows in Analysis or DataTable.`},
    ].filter(Boolean),
  },
  draft: {display: "edit_draft", validate: isEditDraft, needs: () => []},
});

const ref = z.string().min(1).max(200);
// A schema object identifies its component, so each one gets its own.
const fromSource = () => z.object({source: ref});

// Each component is declared once. The prompt, schema, server validator,
// layout policy and renderer vocabulary all derive from this list.
//   slot     where the component may be placed (see the containers' props)
//   source   the source kind it reads; primary when it makes that source visible
//   shows    what it displays of its source, matched against sourceKinds.needs
//   owns     it already includes its source's summary, scope and rows
//   inline   its children belong to the enclosing panel
//   order    position among siblings once a panel has an owning component
//   note     assistant-authored text it carries
//   check    a property rule against the bound source
export const components = Object.freeze([
  {
    name: "Stack",
    description: "Root response layout; reference separately defined children for progressive rendering.",
    props: (slot) => z.object({children: z.array(slot("content", "group", "views")).min(1).max(20)}),
  },
  {
    name: "Card",
    slot: "group",
    inline: true,
    description: "Group related information under a short title. Primary Analysis and DraftEditor already own their surfaces; avoid a second title around a single result.",
    props: (slot) => z.object({title: z.string().max(150), children: z.array(slot("content")).max(12)}),
  },
  {
    name: "Tabs",
    slot: "views",
    description: "Alternative views of the same response, such as chart and details.",
    props: (slot) => z.object({items: z.array(slot("view")).min(1).max(5)}),
  },
  {
    name: "Tab",
    slot: "view",
    description: "One labelled view in Tabs.",
    props: (slot) => z.object({label: z.string().max(80), children: z.array(slot("content", "group")).max(12)}),
  },
  {
    name: "Text",
    slot: "content",
    order: 2,
    note: (props) => props.text,
    description: "Short explanatory text. Never restate editable values or recompute business totals.",
    props: () => z.object({text: z.string().max(2000)}),
  },
  {
    name: "Analysis",
    slot: "content",
    source: "analysis",
    primary: true,
    owns: true,
    shows: ["chart", "rows"],
    description: "Authoritative chart with conclusions, scope, totals, warnings and folded accessible data. Use the exact trusted source reference. Prefer standalone Analysis; do not repeat these facts in sibling Summary, DataTable, Scope or prose. Use Tabs for requested alternative views.",
    props: fromSource,
  },
  {
    name: "DataTable",
    slot: "content",
    source: "analysis",
    primary: true,
    shows: ["rows"],
    description: "Visible detail table for an analysis ui_ref, preserving IDs and selected rows.",
    props: fromSource,
  },
  {
    name: "Metric",
    slot: "content",
    source: "analysis",
    primary: true,
    check: (props, source) => Number.isFinite(source?.dataset?.[props.metric]) ? null : "Metric is not available for this dataset.",
    description: "Read an authoritative metric from an analysis ui_ref. No model-authored numbers.",
    props: () => z.object({source: ref, metric: z.enum(["total", "selected_total", "group_count"])}),
  },
  {
    name: "Scope",
    slot: "content",
    source: "analysis",
    description: "Show the actual filters and coverage of an analysis ui_ref.",
    props: fromSource,
  },
  {
    name: "DraftEditor",
    slot: "content",
    source: "draft",
    primary: true,
    description: "Complete durable editor for a prepare tool ui_ref: save, validate, preview, confirm and cancel. Never reconstruct its fields or submit controls.",
    props: fromSource,
  },
  {
    name: "DraftHelp",
    slot: "content",
    source: "draft",
    description: "Stable instructions for a draft ui_ref. Use with DraftEditor instead of Text or FollowUp; never freeze draft values or submission status in generated prose.",
    props: fromSource,
  },
  {
    name: "FollowUp",
    slot: "content",
    order: 3,
    description: "A user-clicked follow-up question; starts a new conversation turn and does not directly execute business operations.",
    props: () => z.object({label: z.string().min(1).max(100), prompt: z.string().min(1).max(1000)}),
  },
  {
    name: "Summary",
    slot: "content",
    source: "analysis",
    primary: true,
    description: "Trusted analytical conclusions calculated from the actual source, including ranking leaders and eligible selected share. Analysis already includes these facts before its chart; use standalone Summary with a table or other layout, not as a duplicate after Analysis.",
    props: fromSource,
  },
  {
    name: "Notice",
    slot: "content",
    order: (props) => props.level === "warning" ? 0 : 2,
    note: (props) => props.level === "info" ? props.text : null,
    description: "A short assistant explanation or warning. Clearly marked as assistant-authored; never use for draft status, editable values or write actions.",
    props: () => z.object({level: z.enum(["info", "warning"]), text: z.string().min(1).max(1000)}),
  },
]);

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
  return createLibrary({id: LIBRARY_ID, root: components[0].name, components: components.map(define)});
}

export const contractLibrary = createUILibrary();
