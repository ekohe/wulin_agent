import {strings} from "./strings.js";
export function isOperationReceipt(result) {
  const r = result?.receipt;
  return (
    result?.success === true &&
    !result.error &&
    (!result.errors ||
      (Array.isArray(result.errors) && !result.errors.length)) &&
    r?.version === 1 &&
    ["create", "update", "destroy"].includes(r.operation) &&
    typeof r.resource === "string" &&
    (r.id == null || typeof r.id === "string" || Number.isSafeInteger(r.id))
  );
}
export function receiptText(result) {
  const r = result.receipt;
  return `${strings.operationLabels[r.operation]} · ${r.resource}${r.id == null ? "" : ` · ${strings.recordId(r.id)}`}`;
}
