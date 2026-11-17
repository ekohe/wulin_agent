import {isEditDraft} from "../../../packages/response-ui/src/draft.js";
import {strings} from "./strings";
export {isEditDraft, canConfirmDraft} from "../../../packages/response-ui/src/draft.js";

export async function requestEditDraft(id, action, revision, values) {
  const response = await fetch(`/wulin_agent/edit_drafts/${encodeURIComponent(id)}`, {
    method: action ? "PATCH" : "GET",
    headers: {"Content-Type": "application/json", "Accept": "application/json",
      "X-CSRF-Token": document.querySelector('meta[name="csrf-token"]')?.content},
    credentials: "same-origin",
    ...(action ? {body: JSON.stringify({draft_action: action, revision, ...(values ? {values} : {})})} : {}),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || strings.draftRequestFailed(response.status));
  if (!isEditDraft(result)) throw new Error(strings.draftUnsupported);
  return result;
}
