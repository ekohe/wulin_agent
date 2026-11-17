import {test} from "node:test";
import assert from "node:assert/strict";
import {isAnalysisResult} from "../../packages/response-ui/src/analysisResult.js";
import {previewAnalysis} from "../../app/javascript/wulin_agent/ui/preview/previewData";
import {analysisWarnings} from "../../packages/response-ui/src/analysisResult.js";
import {exportTurn} from "../../app/javascript/wulin_agent/turnPresentation";
import {analysisSummary} from "../../packages/response-ui/src/analysisSummary.js";

const temporal = () => ({...previewAnalysis, provenance: {version: 1, kind: "server_tool", tool: "host_report"},
  dataset: {...previewAnalysis.dataset, rows: [{id: "2026-09-01", label: "September", value: 700}, {id: "2026-10-01", label: "October", value: 1000}], group_count: 2, selection: {returned: 2, limited: false}, total: 1700, selected_total: 1700,
    dimension: {name: "month", label: "Month", type: "temporal"}, scope: {...previewAnalysis.dataset.scope, temporal: {version: 1, calendar: "gregorian", grain: "month", timezone: "date_only", completeness: "unknown", missing_periods: "omit", period: {from: "2026-01-01", to: "2026-12-31"}}}},
  presentation: {type: "line", task: "time_series", requested: "line"}});

test("declared time semantics validate while historical snapshots remain readable", () => {
  const result = temporal();
  assert.equal(isAnalysisResult(result), true);
  delete result.dataset.scope.temporal;
  delete result.provenance;
  assert.equal(isAnalysisResult(result), true);
});

test("time semantics reject fabricated zero policies, reversed dates and invalid zones", () => {
  for (const patch of [{missing_periods: "zero"}, {completeness: "complete"}, {timezone: "invented"}, {period: {from: "2026-12-01", to: "2026-01-01"}}, {period: {from: "2026-02-30"}}, {period: {from: null}}]) {
    const result = temporal();
    Object.assign(result.dataset.scope.temporal, patch);
    assert.equal(isAnalysisResult(result), false);
  }
});

test("a line cannot silently bridge a missing calendar bucket", () => {
  const result = temporal();
  result.dataset.rows[1].id = "2026-11-01";
  assert.equal(isAnalysisResult(result), false);
  result.presentation.type = "table";
  assert.equal(isAnalysisResult(result), true);
});

test("partial boundary months are valid but out-of-period or unaligned points are not", () => {
  const result = temporal();
  result.dataset.scope.temporal.period = {from: "2026-09-15", to: "2026-10-10"};
  assert.equal(isAnalysisResult(result), true);
  result.dataset.rows[0].id = "2026-09-15";
  assert.equal(isAnalysisResult(result), false);
  result.dataset.rows[0].id = "2026-08-01";
  assert.equal(isAnalysisResult(result), false);
});

test("unknown provenance versions cannot acquire a computed-by attribution", () => {
  const result = temporal();
  result.provenance = {version: 99, kind: "server_tool", tool: "host_report"};
  assert.equal(isAnalysisResult(result), false);
});

test("copied analysis preserves provider, calendar and missing-period limitations", async () => {
  const result = temporal();
  result.warnings = ["Missing periods are not zero."];
  const text = await exportTurn([{role: "assistant", content: [{type: "tool-call", toolCallId: "a", toolName: "host_report", args: {}, result}]}], 0);
  assert.match(text, /Computed by: host_report/);
  assert.match(text, /gregorian · month · date_only/);
  assert.match(text, /Missing periods are not zero/);
  delete result.dataset.scope.temporal;
  assert.match(analysisWarnings(result).join(" "), /Historical snapshot/);
});

test("an empty observed-only period is not summarized as a measured zero", () => {
  const result = temporal();
  Object.assign(result.dataset, {rows: [], group_count: 0, selection: {returned: 0, limited: false}, total: 0, selected_total: 0});
  result.presentation.type = "table";
  assert.equal(isAnalysisResult(result), true);
  assert.deepEqual(analysisSummary(result), []);
});

test("the last supported calendar year validates without a date arithmetic crash", () => {
  const result = temporal();
  result.dataset.scope.temporal.period = {};
  result.dataset.rows[0].id = "9999-11-01";
  result.dataset.rows[1].id = "9999-12-01";
  assert.equal(isAnalysisResult(result), true);
});
