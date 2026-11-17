import {useState} from "react";
import {analysisTable} from "../analysisResult.js";
import {GridResultTable} from "./GridResultTable.jsx";
import {SupportingText} from "./SupportingText.jsx";
import {formatNumber} from "../presentationFormat.js";
import {strings} from "../strings.js";

export function AnalysisDataTable({result, showScope = false}) {
  return <div className="wulin-agent-analysis-data">
    {showScope && <SupportingText>{result.dataset.scope.summary?.trim() || result.dataset.scope.description}</SupportingText>}
    <GridResultTable result={analysisTable(result)} formatValue={(v) => formatNumber(v, result.dataset.measure)} showSummary={false} />
    {result.dataset.selection.limited && !result.presentation.composition && <SupportingText>{strings.analysisSelection(result.dataset.selection.returned, result.dataset.group_count)}</SupportingText>}
  </div>;
}

export function AnalysisDetails({result, includeTable = true}) {
  const [open, setOpen] = useState(false);
  const {dataset} = result;
  return <details className="wulin-agent-result-details wulin-agent-analysis-details" onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary>{strings.dataDetails}</summary>
    {open && <div className="wulin-agent-analysis-details__body">
      {includeTable && <AnalysisDataTable result={result} />}
      <SupportingText>{dataset.scope.description}</SupportingText>
      {dataset.rows.length > 0 && Number.isFinite(dataset.selected_total) && Number.isFinite(dataset.total) && <SupportingText>{strings.analysisTotals(formatNumber(dataset.selected_total, dataset.measure), formatNumber(dataset.total, dataset.measure), dataset.measure.label)}</SupportingText>}
      {dataset.scope.source && <SupportingText>{strings.analysisSource}: {dataset.scope.source_label || dataset.scope.source}</SupportingText>}
      {result.provenance && <SupportingText>{strings.analysisProvider}: {result.provenance.tool}</SupportingText>}
      {dataset.scope.temporal && <SupportingText>{strings.analysisCalendar}: {dataset.scope.temporal.calendar} · {dataset.scope.temporal.grain} · {dataset.scope.temporal.timezone}</SupportingText>}
      {Number.isFinite(Date.parse(dataset.scope.as_of)) && <SupportingText>{strings.analysisAsOf}: {new Date(dataset.scope.as_of).toLocaleString()}</SupportingText>}
      {Number.isInteger(dataset.scope.matched_records) && <SupportingText>{strings.analysisRecords}: {dataset.scope.matched_records}</SupportingText>}
      {result.presentation.composition && <SupportingText>{strings.chartWholeScope}</SupportingText>}
    </div>}
  </details>;
}
