import {resultText} from "../../../packages/response-ui/src/resultText.js";
import {isEditDraft, requestEditDraft} from "./editDraft";
import {presentationOwner} from "./openui/validation";
import {responsePlan, turnTools} from "./responsePlan";
export {turnTools} from "./responsePlan";
import {strings} from "./strings";
import {toolError} from "./toolOutcome";

export function turnParts(messages, index) {
  if (messages[index]?.role !== "assistant") return [];
  let first = index,
    last = index;
  while (first > 0 && messages[first - 1].role === "assistant") first--;
  while (last + 1 < messages.length && messages[last + 1].role === "assistant")
    last++;
  return messages.slice(first, last + 1).flatMap((m) => m.content || []);
}
export function planTurn(parts) { return responsePlan(parts, {composition: presentationOwner(parts)}); }
export function turnSources(parts) { return planTurn(parts).sources; }
export async function exportTurn(
  messages,
  index,
  {loadDraft = requestEditDraft} = {},
) {
  if (messages[index]?.role !== "assistant") throw new Error(strings.copyFailed);
  const parts = turnParts(messages, index),
    plan = planTurn(parts),
    sources = plan.sources,
    out = [];
  for (const source of sources) {
    // Mutable drafts require a fresh authorized read; serialization stays pure.
    const snapshot = isEditDraft(source) ? await loadDraft(source.id) : source;
    if (isEditDraft(source) && (!isEditDraft(snapshot) || snapshot.id !== source.id || snapshot.revision < source.revision))
      throw new Error(strings.draftUnsupported);
    out.push(resultText(snapshot));
  }
  for (const entry of plan.entries)
    if (entry.role === "error") out.push(`${entry.tool.toolName}: ${toolError(entry.raw)}`);
  if (!sources.length && !out.length)
    out.push(
      ...parts
        .filter((p) => p.type === "text" && p.text.trim())
        .map((p) => p.text.trim()),
    );
  return [...new Set(out)].join("\n\n");
}
