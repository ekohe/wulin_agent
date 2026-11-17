import {strings} from "./strings";

export function toolError(result) {
  if (!result || typeof result !== "object") return null;
  const errors = result.errors;
  const hasErrors =
    typeof errors === "string"
      ? Boolean(errors)
      : errors && typeof errors === "object" && Object.keys(errors).length > 0;
  if (
    !result.error &&
    result.status !== "error" &&
    result.success !== false &&
    !hasErrors
  )
    return null;
  const detail = result.error || errors || result.message;
  return detail == null
    ? strings.operationFailed
    : typeof detail === "object"
      ? JSON.stringify(detail)
      : String(detail);
}
// Tool names are identifiers; people read "Analyze grid", not "analyze_grid".
export function toolLabel(name) {
  const words = String(name ?? "").replace(/[_-]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
export function toolStatus(part) {
  if (toolError(part.result)) return "failed";
  if (part.result?.status === "expired") return "expired";
  if (part.result?.status === "rejected" || part.approval?.approved === false)
    return "rejected";
  return part.result == null || part.result.status === "approval_required"
    ? "running"
    : "complete";
}
