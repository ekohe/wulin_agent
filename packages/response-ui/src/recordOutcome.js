import {isChartNumber} from "./analysisNumbers.js";
import {isOperationReceipt} from "./operationReceipt.js";

const safeRecordValue = (value) => value == null ||
  ["string", "boolean"].includes(typeof value) ||
  (typeof value === "number" ? isChartNumber(value) :
    Array.isArray(value) ? value.every(safeRecordValue) :
      typeof value === "object" && Object.values(value).every(safeRecordValue));

export function isRecordOutcome(result) {
  const r = result?.record;
  return isOperationReceipt(result) && r?.version === 1 &&
    ["saved", "unavailable", "submitted"].includes(r.state) && Array.isArray(r.fields) &&
    new Set(r.fields.map((field) => field?.name)).size === r.fields.length &&
    r.fields.every((field) => field && typeof field.name === "string" && field.name.length > 0 && typeof field.label === "string" && Object.hasOwn(field, "value") && safeRecordValue(field.value));
}

// Historical calls contain confirmed arguments, not a saved snapshot. Keep the
// distinction explicit; never fetch today's record and present it as history.
export function withLegacyRecord(result, args) {
  if (!isOperationReceipt(result) || result.record || result.receipt.operation === "destroy" || !args?.attributes) return result;
  return {...result, record: {version: 1, state: "submitted", fields: Object.entries(args.attributes).map(([name, value]) => ({
    name, label: name.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase()), value, requested: true, origin: "submitted",
  }))}};
}
export const isMetricResult = (r) => r?.display === "metric" && r.version === 1 && typeof r.title === "string" && Number.isFinite(r.value);
const hasValue = (value) => value != null &&
  (typeof value === "string" ? value.trim().length > 0 :
    Array.isArray(value) ? value.length > 0 :
      typeof value === "object" ? Object.keys(value).length > 0 : true);

export const recordFields = (r) => r.record.fields.filter((f) =>
  f.requested || r.record.state !== "saved" ||
  (r.receipt.operation === "create" && hasValue(f.value)));
