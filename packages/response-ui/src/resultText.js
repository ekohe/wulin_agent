import {isAnalysisResult, analysisTable, analysisWarnings} from "./analysisResult.js";
import {analysisSummary} from "./analysisSummary.js";
import {isEditDraft} from "./draft.js";
import {isRecordOutcome, isMetricResult} from "./recordOutcome.js";
import {isOperationReceipt, receiptText} from "./operationReceipt.js";
import {isGridResult, gridRows} from "./gridResult.js";
import {isChartResult} from "./chartResult.js";
import {formatNumber, formatScalar, formatFilter} from "./presentationFormat.js";
import {strings} from "./strings.js";

function tableText(result, format = String) {
  const rows = gridRows(result);
  if (!rows.length) return strings.gridEmpty;
  return [
    result.columns.map((c) => c.label || c.name).join("\t"),
    ...rows.map((row) =>
      row
        .map((v, i) => (result.columns[i].name === "value" ? format(v) : formatScalar(v)))
        .join("\t"),
    ),
  ].join("\n");
}
function scopeText(scope) {
  if (!scope) return "";
  return [scope.source && `${strings.analysisSource}: ${scope.source}`, scope.filters?.length ? scope.filters.map(formatFilter).join("; ") : strings.scopeNoFilters].filter(Boolean).join("\n");
}
export function resultText(source) {
  const out = [];
    if (isRecordOutcome(source)) {
      out.push(receiptText(source));
      out.push(source.record.state === "saved" ? strings.recordSaved : strings.recordSubmitted);
      if (source.record.state !== "saved") out.push(source.record.state === "submitted" ? strings.recordHistoryUnavailable : strings.recordSnapshotUnavailable);
      out.push(...source.record.fields.map((field) => `${field.label}: ${field.value != null && typeof field.value === "object" ? JSON.stringify(field.value) : formatScalar(field.value)}`));
    } else if (isMetricResult(source)) out.push([`${source.title}: ${formatNumber(source.value)}`, scopeText(source.scope)].filter(Boolean).join("\n"));
    else if (isOperationReceipt(source)) out.push(receiptText(source));
    else if (isEditDraft(source)) {
      const draft = source;
      if (!isEditDraft(draft)) throw new Error(strings.draftUnsupported);
      out.push(
        `${draft.title}\n${strings.draftExportStatus(draft.status, draft.revision)}`,
      );
      if (draft.status === "committed" || draft.status === "validated")
        out.push(
          [
            strings.draftPreview,
            ...draft.changes.map(
              (c) =>
                `${c.label}: ${formatScalar(c.before)} → ${formatScalar(c.after)}`,
            ),
          ].join("\n"),
        );
      else
        out.push(
          ...Object.entries(draft.values).map(
            ([key, value]) =>
              `${draft.form.schema.properties?.[key]?.title || key}: ${formatScalar(value)}`,
          ),
        );
    } else if (isAnalysisResult(source)) {
      out.push(
        [
          source.title,
          ...analysisSummary(source),
          source.dataset.scope.description,
          ...analysisWarnings(source),
          ...(source.provenance ? [`${strings.analysisProvider}: ${source.provenance.tool}`] : []),
          ...(source.dataset.scope.temporal ? [`${strings.analysisCalendar}: ${source.dataset.scope.temporal.calendar} · ${source.dataset.scope.temporal.grain} · ${source.dataset.scope.temporal.timezone}`] : []),
          source.dataset.rows.length ? tableText(analysisTable(source), (v) =>
            formatNumber(v, source.dataset.measure),
          ) : strings.gridEmpty,
        ].join("\n"),
      );
    } else if (isGridResult(source)) out.push([scopeText(source.scope), tableText(source)].filter(Boolean).join("\n"));
    else if (isChartResult(source))
      out.push(
        [
          source.title,
          source.data_scope,
          ...source.data.map(
            (p) =>
              `${p.label}: ${formatNumber(p.value, {precision: source.value_precision})}`,
          ),
        ]
          .filter(Boolean)
          .join("\n"),
      );
  return out.filter(Boolean).join("\n");
}
