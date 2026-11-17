import {memo, useMemo} from "react";
import {analysisChart, analysisWarnings, isAnalysisResult} from "../analysisResult.js";
import {ChartResult} from "./ChartResult.jsx";
import {AnalysisSummary} from "./AnalysisSummary.jsx";
import {AnalysisDataTable, AnalysisDetails} from "./AnalysisDetails.jsx";
import {SupportingText} from "./SupportingText.jsx";
import {strings} from "../strings.js";
import {EmptyResult} from "./EmptyResult.jsx";
import {ResultNotes} from "./ResultNotes.jsx";

export const AnalysisResult = memo(function AnalysisResult({result, showSummary = true}) {
  const chart = useMemo(() => analysisChart(result), [result]);
  if (!isAnalysisResult(result)) return <p role="status">{strings.analysisUnsupported}</p>;
  const {dataset, presentation} = result;
  const fallback = strings.analysisReasons[presentation.reason];
  const scope = dataset.scope.summary?.trim() || dataset.scope.description;
  const coverage = strings.analysisCoverage[dataset.scope.coverage];
  const notes = <ResultNotes messages={analysisWarnings(result)} />;
  const coverageNotice = coverage && <p className="wulin-agent-notice is-warning" role="status">{coverage}</p>;
  if (!dataset.rows.length) return <EmptyResult label={result.title} message={strings.gridEmpty} context={scope}>
    {coverageNotice}
    {notes}
    <AnalysisDetails result={result} includeTable={false} />
  </EmptyResult>;
  return <section aria-label={result.title} className="wulin-agent-analysis">
    <header className="wulin-agent-result-header">
      <h3>{result.title}</h3>
      <p className="wulin-agent-result-description">{scope}</p>
    </header>
    {showSummary && <AnalysisSummary result={result} />}
    {coverageNotice}
    {chart ? <ChartResult result={chart} embedded showData={false} /> : presentation.type === "text"
      ? <p>{dataset.rows.map((row) => `${row.label}: ${row.value}`).join("; ") || strings.gridEmpty}</p>
      : <AnalysisDataTable result={result} />}
    {fallback && presentation.reason !== "empty_data" && <SupportingText role="status">{fallback}</SupportingText>}
    {chart && dataset.selection.limited && !presentation.composition && <SupportingText>{strings.analysisSelection(dataset.selection.returned, dataset.group_count)}</SupportingText>}
    {notes}
    <AnalysisDetails result={result} includeTable={Boolean(chart)} />
  </section>;
});
