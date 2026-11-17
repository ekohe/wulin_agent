import {RecordResult, MetricResult} from "./RecordResult";
import {isRecordOutcome, isMetricResult} from "../recordOutcome";
import {GridResultTable} from "./GridResultTable";
import {isGridResult} from "../gridResult";
import {isChartResult} from "../chartResult";
import {ChartResult} from "./ChartResult";
import {AnalysisResult} from "./AnalysisResult";
import {EditDraft} from "./EditDraft";
import {OperationReceipt} from "./OperationReceipt";
import {isOperationReceipt} from "../operationReceipt";
import {sourceKinds} from "../openui/contract";

const displays = (kind) => (result) => result?.display === sourceKinds[kind].display;

// One entry per result kind a tool can return. A `source` view steps aside
// when a composition already shows that result.
const resultViews = [
  {matches: isChartResult, View: ChartResult},
  {matches: displays("analysis"), View: AnalysisResult, source: true},
  {matches: displays("draft"), View: EditDraft, source: true},
  {matches: isGridResult, View: GridResultTable},
  {matches: isRecordOutcome, View: RecordResult},
  {matches: (result) => isOperationReceipt(result) && !isRecordOutcome(result), View: OperationReceipt},
  {matches: isMetricResult, View: MetricResult},
];

export const viewsFor = (result, {composed}) =>
  resultViews.filter((view) => view.matches(result) && !(view.source && composed));
