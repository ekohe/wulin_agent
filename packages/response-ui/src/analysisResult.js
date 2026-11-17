import {isChartNumber} from "./analysisNumbers.js";
import {isChartResult} from "./chartResult.js";
import {formatShare} from "./presentationFormat.js";
import {validTemporalScope} from "./temporalScope.js";
import {strings} from "./strings.js";

export function analysisWarnings(result) {
  return [...new Set([
    ...(Array.isArray(result.warnings) ? result.warnings.filter(warning => typeof warning === "string") : []),
    ...(result.dataset?.dimension?.type === "temporal" && !result.dataset.scope?.temporal ? [strings.historicalTimeScope] : []),
  ])];
}

// Validate persisted composition before rendering: never normalize a top-N
// selection to 100% or accept a denominator disconnected from the host dataset.
function validComposition(result) {
  const c = result.presentation.composition;
  const d = result.dataset;
  if (
    !c ||
    c.basis !== "matching_scope" ||
    c.denominator !== d.total ||
    d.scope.coverage !== "complete" ||
    d.measure.additive !== true ||
    d.measure.partitioned !== true ||
    !isChartNumber(c.denominator) ||
    c.denominator <= 0 ||
    !Array.isArray(c.parts) ||
    c.parts.length < 1 ||
    c.parts.length > 6
  )
    return false;
  const entities = c.parts.filter((p) => p?.kind === "entity");
  const remainder = c.parts.filter((p) => p?.kind === "remainder");
  if (
    entities.length !== d.rows.length ||
    remainder.length !== (d.selection.limited ? 1 : 0)
  )
    return false;
  if (
    entities.some(
      (p, i) =>
        p.id !== d.rows[i].id ||
        p.label !== d.rows[i].label ||
        p.value !== d.rows[i].value,
    )
  )
    return false;
  if (remainder.some((p) => p.group_count !== d.group_count - d.rows.length))
    return false;
  return (
    c.parts.every(
      (p) =>
        p &&
        ["entity", "remainder"].includes(p.kind) &&
        typeof p.id === "string" &&
        typeof p.label === "string" &&
        isChartNumber(p.value) &&
        p.value >= 0 &&
        Number.isFinite(p.share) &&
        Math.abs(p.share - p.value / c.denominator) < 1e-9,
    ) &&
    new Set(c.parts.map((p) => p.id)).size === c.parts.length &&
    Math.abs(c.parts.reduce((s, p) => s + p.value, 0) - c.denominator) <=
      Math.max(1, c.denominator) * 1e-9
  );
}

export function isAnalysisResult(result) {
  return Boolean(
    result?.display === "analysis" &&
      validTemporalScope(result) &&
      (result.provenance == null || (result.provenance.version === 1 && result.provenance.kind === "server_tool" && typeof result.provenance.tool === "string" && result.provenance.tool.length > 0)) &&
      result.version === 1 &&
      typeof result.title === "string" &&
      ["total", "selected_total"].every((key) => !Object.hasOwn(result.dataset || {}, key) || isChartNumber(result.dataset[key])) &&
      Array.isArray(result.dataset?.rows) &&
      result.dataset.rows.length <= 1000 &&
      result.dataset.dimension &&
      result.dataset.measure &&
      (result.dataset.dimension.label == null ||
        typeof result.dataset.dimension.label === "string") &&
      (result.dataset.measure.label == null ||
        typeof result.dataset.measure.label === "string") &&
      (result.dataset.scope?.source_label == null ||
        typeof result.dataset.scope.source_label === "string") &&
      typeof result.dataset.scope?.description === "string" &&
      (result.dataset.scope.summary == null || (typeof result.dataset.scope.summary === "string" && result.dataset.scope.summary.length <= 240)) &&
      Number.isInteger(result.dataset.group_count) &&
      result.dataset.group_count >= result.dataset.rows.length &&
      result.dataset.selection?.returned === result.dataset.rows.length &&
      typeof result.dataset.selection?.limited === "boolean" &&
      ["bar", "line", "pie", "donut", "table", "text"].includes(
        result.presentation?.type,
      ) &&
      [undefined, "highest", "lowest"].includes(result.presentation.order) &&
      result.dataset.rows.every(
        (row) =>
          row &&
          typeof row.id === "string" &&
          typeof row.label === "string" &&
          isChartNumber(row.value) &&
          (result.dataset.dimension.type !== "temporal" ||
            Number.isFinite(Date.parse(row.id))),
      ) &&
      new Set(result.dataset.rows.map((row) => row.id)).size ===
        result.dataset.rows.length &&
      ((result.presentation.type !== "donut" &&
        !result.presentation.composition) ||
        validComposition(result)),
  );
}

export function analysisChart(result) {
  if (
    !isAnalysisResult(result) ||
    !["bar", "line", "pie", "donut"].includes(result.presentation.type)
  )
    return null;
  const {dataset, presentation, title} = result;
  const rows = presentation.composition?.parts || dataset.rows;
  const labels = rows.map((row) => row.label);
  const chart = {
    display: "chart",
    type: presentation.type,
    title,
    orientation: presentation.type === "bar" ? "horizontal" : undefined,
    time_axis: dataset.dimension.type === "temporal",
    ...(presentation.composition
      ? {composition: presentation.composition}
      : {}),
    data: rows.map(({id, label, value, share, kind}) => ({
      key: id,
      label:
        labels.indexOf(label) !== labels.lastIndexOf(label)
          ? `${label} [${id}]`
          : label,
      value,
      share,
      kind,
      ...(dataset.dimension.type === "temporal" ? {time: Date.parse(id)} : {}),
    })),
    x: dataset.dimension.label,
    y: dataset.measure.label,
    value_precision: dataset.measure.precision,
    data_scope: dataset.scope.description,
  };
  return isChartResult(chart) ? chart : null;
}

export function analysisTable(result, {composition = Boolean(result.presentation?.composition || result.presentation?.task === "composition")} = {}) {
  const parts = composition ? result.presentation.composition?.parts : null;
  const shareRows = !parts && composition && result.dataset.scope.coverage === "complete" &&
    result.dataset.measure.additive === true && result.dataset.measure.partitioned === true &&
    result.dataset.total > 0 && result.dataset.rows.every((r) => r.value >= 0);
  const rows = parts
    ? parts.map((part) => ({
        ...part,
        share: formatShare(part.share, result.dataset.measure.locale),
      }))
    : shareRows ? result.dataset.rows.map((row) => ({...row, share: formatShare(row.value / result.dataset.total, result.dataset.measure.locale)})) : result.dataset.rows;
  const hasDuplicateLabels =
    new Set(rows.map((row) => row.label)).size !== rows.length;
  return {
    display: "grid",
    columns: [
      ...(hasDuplicateLabels ? [{name: "id", label: "ID"}] : []),
      {name: "label", label: result.dataset.dimension.label || "Category"},
      {name: "value", label: result.dataset.measure.label || "Value"},
      ...(parts || shareRows ? [{name: "share", label: "Share"}] : []),
    ],
    total: parts ? rows.length : result.dataset.group_count,
    rows,
  };
}
