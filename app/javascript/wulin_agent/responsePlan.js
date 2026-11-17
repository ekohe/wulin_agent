import {isAnalysisResult} from "./analysisResult";
import {isEditDraft} from "./editDraft";
import {isGridResult, visibleGrid} from "./gridResult";
import {isChartResult} from "./chartResult";
import {isOperationReceipt} from "./operationReceipt";
import {isMetricResult, withLegacyRecord} from "./recordOutcome";
import {sameFormValues} from "../../../packages/response-ui/src/draft.js";
import {normalizeResultNumbers} from "../../../packages/response-ui/src/analysisNumbers.js";
import {sourceKinds} from "./openui/contract";
import {toolError} from "./toolOutcome";

export function turnTools(parts) {
  const calls = new Map();
  for (const part of parts) if (part.type === "tool-call") calls.set(part.toolCallId, part);
  return [...calls.values()];
}
const displayable = (r) => isAnalysisResult(r) || isEditDraft(r) || isGridResult(r) || isChartResult(r) || isOperationReceipt(r) || isMetricResult(r);
const resultRole = (r) => r?.response?.version === 1 ? r.response.role : "auto";
const mutation = (t) => (t.result?.response?.version === 1 && t.result.response.kind === "mutation") || isOperationReceipt(t.result) ||
  ["create_record", "update_record", "destroy_record"].includes(t.toolName) || Boolean(t.approval);

// A corrected read may fill missing arguments, but must preserve every value
// already specified, including filter shape and target identity.
function extendsArguments(before, after) {
  if (before === after) return true;
  if (!before || !after || typeof before !== "object" || typeof after !== "object") return false;
  if (Array.isArray(before)) return Array.isArray(after) && before.length === after.length && before.every((v, i) => extendsArguments(v, after[i]));
  return !Array.isArray(after) && Object.keys(before).every((key) => Object.hasOwn(after, key) && extendsArguments(before[key], after[key]));
}
function recoveredContextRead(entry, later) {
  const tool = entry.tool;
  return tool?.args?.result_role === "context" && !mutation(tool) && later.some((next) =>
    next.tool?.toolName === tool.toolName && !mutation(next.tool) && !toolError(next.raw) &&
    next.raw?.response?.version === 1 && next.raw.response.kind === "data" &&
    displayable(next.result) && extendsArguments(tool.args, next.tool.args));
}

// The single answer-selection policy for rendering, notes and clipboard export.
// Explicit roles preserve mixed read/write requests. Legacy automatic grids stay
// available in diagnostics when a write/editor/analysis is the turn's outcome.
export function responsePlan(parts = [], {composition = null} = {}) {
  const tools = turnTools(parts);
  const candidate = composition;
  const entries = tools.map((tool) => ({id: tool.toolCallId, tool, raw: tool.result,
    result: isGridResult(tool.result) ? visibleGrid(tool.result) : withLegacyRecord(tool.result, tool.args), role: "diagnostic"}));
  const hasMutation = tools.some(mutation);
  const rich = entries.some((e) => resultRole(e.result) !== "context" && (isAnalysisResult(e.result) || isEditDraft(e.result)));
  for (const entry of entries) {
    const r = entry.result;
    if (!displayable(r)) continue;
    const declared = resultRole(r);
    entry.role = declared === "context" ? "diagnostic" :
      isGridResult(r) && declared !== "answer" && (hasMutation || rich) ? "diagnostic" : "answer";
  }
  // Legacy layouts may retain the only copy of a source. Read validated source
  // payloads independently of layout validity; standalone tool results win.
  for (const tool of [...tools].reverse()) {
    const layout = tool.result;
    if (layout?.display !== "openui" || layout.version !== 1 || layout.streaming ||
        !layout.sources || typeof layout.sources !== "object" || Array.isArray(layout.sources)) continue;
    for (const [id, raw] of Object.entries(layout.sources)) {
      const r = normalizeResultNumbers(raw);
      if (!Object.values(sourceKinds).some(kind => kind.validate(r))) continue;
      if (!entries.some(e => (e.result?.ui_ref || e.id) === id))
        entries.push({id, raw: r, result: r, role: resultRole(r) === "context" ? "diagnostic" : "answer"});
    }
  }
  const sources = [], seen = new Set(), answers = new Map();
  for (const entry of entries) if (entry.role === "answer") {
    const key = entry.result.ui_ref || (isEditDraft(entry.result) ? entry.result.id : entry.id);
    if (seen.has(key)) { entry.role = "diagnostic"; continue; }
    seen.add(key);
    answers.set(entry.result.ui_ref || entry.id, entry);
    sources.push(entry.result);
  }
  const owner = candidate && Object.entries(candidate.result.sources || {}).every(([id, source]) => {
    const entry = answers.get(id);
    return entry && sameFormValues(normalizeResultNumbers(source), normalizeResultNumbers(entry.result));
  }) ? candidate : null;
  if (owner) {
    const binding = entries.find(e => e.id === owner.toolCallId);
    if (binding) binding.role = "layout";
  }
  for (const [index, entry] of entries.entries()) {
    if (toolError(entry.raw) && entry.tool?.toolName !== "present_openui" && !(sources.length && (entry.raw?.code === "query_scope_required" || recoveredContextRead(entry, entries.slice(index + 1))))) entry.role = "error";
    if (["rejected", "expired"].includes(entry.raw?.status)) entry.role = "status";
  }
  return {tools, entries, sources, owner, restored: entries.filter((entry) => !entry.tool && entry.role === "answer"),
    entry: (id, raw) => entries.find((e) => id ? e.id === id : e.raw === raw),
  };
}
