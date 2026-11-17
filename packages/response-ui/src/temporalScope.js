const isoDate = (value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const nextBucket = (id, grain) => {
  const date = new Date(id);
  if (grain === "month") date.setUTCMonth(date.getUTCMonth() + 1);
  else date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().split("T")[0];
};

// Optional for historical snapshots; strict whenever a provider declares v1.
export function validTemporalScope(result) {
  const t = result.dataset?.scope?.temporal;
  if (t == null) return true;
  if (result.dataset?.dimension?.type !== "temporal") return false;
  if (t.version !== 1 || t.calendar !== "gregorian" || !["day", "month"].includes(t.grain) || t.completeness !== "unknown" || t.missing_periods !== "omit" || typeof t.timezone !== "string") return false;
  if (t.timezone !== "date_only") {
    try { new Intl.DateTimeFormat("en", {timeZone: t.timezone}); } catch { return false; }
  }
  const period = t.period;
  if (!period || typeof period !== "object" || Array.isArray(period) || Object.keys(period).some(key => !["from", "to"].includes(key)) || Object.values(period).some(value => !isoDate(value))) return false;
  if (period.from && period.to && period.from > period.to) return false;
  const rows = result.dataset.rows;
  if (!Array.isArray(rows) || rows.some(row => {
    if (!isoDate(row?.id) || (t.grain === "month" && !row.id.endsWith("-01"))) return true;
    const end = new Date(nextBucket(row.id, t.grain));
    end.setUTCDate(end.getUTCDate() - 1);
    return (period.to && row.id > period.to) || (period.from && end.toISOString().slice(0, 10) < period.from);
  })) return false;
  const ids = rows.map(row => row.id).sort();
  return result.presentation?.type !== "line" || ids.every((id, i) => i === 0 || id === nextBucket(ids[i - 1], t.grain));
}
