import {formFields, fieldError} from "./structuredForm.js";
import {strings} from "./strings.js";

export function isEditDraft(value) {
  return value?.display === "edit_draft" && value.version === 1 && typeof value.id === "string" &&
    typeof value.title === "string" && Number.isInteger(value.revision) && value.revision >= 0 &&
    ["draft", "validated", "committed", "cancelled", "expired"].includes(value.status) &&
    value.field_errors && typeof value.field_errors === "object" && !Array.isArray(value.field_errors) &&
    Object.values(value.field_errors).every((messages) => typeof messages === "string" || (Array.isArray(messages) && messages.every((m) => typeof m === "string"))) &&
    Array.isArray(value.changes) && value.changes.every((change) => change &&
      typeof change.field === "string" && typeof change.label === "string" &&
      [change.before, change.after].every((v) => v == null || ["string", "number", "boolean"].includes(typeof v))) &&
    formFields(value.form, value.values) !== null;
}

export const isTerminalDraft = draft => ["committed", "cancelled", "expired"].includes(draft.status);

export function canConfirmDraft(draft, values) {
  return isEditDraft(draft) && draft.status === "validated" && draft.validated_revision === draft.revision &&
    Object.keys(draft.field_errors).length === 0 && formFields(draft.form, values)?.every(field => !fieldError(field, strings)) &&
    sameFormValues(values, draft.values);
}

export function sameFormValues(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((value, i) => sameFormValues(value, b[i]));
  return !Array.isArray(b) && Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(key => Object.hasOwn(b, key) && sameFormValues(a[key], b[key]));
}

