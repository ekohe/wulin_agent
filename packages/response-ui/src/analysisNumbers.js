// Read compatibility for Rails BigDecimal values stored as decimal strings in
// v1 analysis snapshots. Do not coerce arbitrary tool output or editable money.
const normalized = new WeakMap();
export const isChartNumber = (value) => typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= Number.MAX_SAFE_INTEGER;
function decimalKey(text) {
  const match = /^(-?)(0|[1-9]\d*)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(text);
  if (!match) return null;
  let digits = (match[2] + (match[3] || "")).replace(/^0+/, "");
  if (!digits) return "0";
  let exponent = Number(match[4] || 0) - (match[3]?.length || 0);
  while (digits.endsWith("0")) { digits = digits.slice(0, -1); exponent++; }
  return `${match[1]}${digits}e${exponent}`;
}
function number(value, ratio = false) {
  if (typeof value !== "string" || value.length > 200 || decimalKey(value) == null) return value;
  const parsed = Number(value);
  if (!isChartNumber(parsed)) return value;
  if (ratio ? parsed < 0 || parsed > 1 : decimalKey(value) !== decimalKey(String(parsed))) return value;
  return parsed;
}
export const parseExactNumber = text => number(text);
function analysis(result) {
  const dataset = result.dataset;
  if (!dataset || !Array.isArray(dataset.rows)) return result;
  const copy = {...result, dataset: {...dataset, rows: dataset.rows.map((row) => row && typeof row === "object" ? {...row, value: number(row.value)} : row)}};
  for (const key of ["total", "selected_total"]) if (Object.hasOwn(dataset, key)) copy.dataset[key] = number(dataset[key]);
  const composition = result.presentation?.composition;
  if (composition && Array.isArray(composition.parts)) copy.presentation = {...result.presentation, composition: {
    ...composition, denominator: number(composition.denominator),
    parts: composition.parts.map((part) => part && typeof part === "object" ? {...part, value: number(part.value), share: number(part.share, true)} : part),
  }};
  return copy;
}
export function normalizeResultNumbers(result) {
  if (!result || typeof result !== "object") return result;
  if (normalized.has(result)) return normalized.get(result);
  let value = result;
  if (result.display === "analysis" && result.version === 1) value = analysis(result);
  else if (result.display === "openui" && result.version === 1 && result.sources && typeof result.sources === "object" && !Array.isArray(result.sources))
    value = {...result, sources: Object.fromEntries(Object.entries(result.sources).map(([key, source]) => [key, source?.display === "analysis" && source.version === 1 ? normalizeResultNumbers(source) : source]))};
  normalized.set(result, value);
  return value;
}
