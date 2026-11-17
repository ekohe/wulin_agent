import {test} from "node:test";
import assert from "node:assert/strict";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {AnalysisResult} from "../../packages/response-ui/src/index.js";
import {analysisTable} from "../../packages/response-ui/src/core.js";
import {previewAnalysis} from "../../app/javascript/wulin_agent/ui/preview/previewData";
import {OpenUIResult} from "../../app/javascript/wulin_agent/openui/OpenUIResult";
import {inspectPresentation} from "../../app/javascript/wulin_agent/openui/validation";
import {exportTurn} from "../../app/javascript/wulin_agent/turnPresentation";

const compose = (ui, source = previewAnalysis) => ({display: "openui", version: 1, library: "wulin-ui", ui, sources: {a: source}});
const render = (result) => renderToStaticMarkup(createElement(OpenUIResult, {result}));

test("analysis owns one primary view and keeps data lazy without hiding warnings", () => {
  const result = {...previewAnalysis, warnings: ["Check source coverage"]};
  const html = renderToStaticMarkup(createElement(AnalysisResult, {result}));
  assert.equal((html.match(/wulin-agent-chart__composition/g) || []).length, 1);
  assert.equal((html.match(/<table/g) || []).length, 0);
  assert.match(html, /Check source coverage/);
  assert.match(html, /80%/);
  assert.doesNotMatch(html, /ANALYSIS|optimized for this screen|Percentages use the total/);
});

test("a validated analysis remains visible while its surrounding layout streams", () => {
  const result = {...compose('root = Stack([Analysis("a"), Text("Notes")])'), streaming: true};
  const html = render(result);
  assert.match(html, /wulin-agent-chart__composition/);
  assert.match(html, /80%/);
});

test("same-panel table and summary duplicates collapse into Analysis's owned disclosure", () => {
  const result = compose('root = Stack([Notice("info", "Additional context"), Analysis("a"), Summary("a"), DataTable("a")])');
  const html = render(result);
  assert.equal((html.match(/<table/g) || []).length, 0);
  assert.equal((html.match(/aria-label="Key results"/g) || []).length, 1);
  assert.ok(html.indexOf('class="wulin-agent-analysis"') < html.indexOf('Additional context'));
  assert.deepEqual(inspectPresentation(result).notes, ["Additional context"]);
});

test("explicit alternative tabs retain a composition table including Others and Share", () => {
  const result = compose('root = Stack([Tabs([Tab("Chart", [Analysis("a")]), Tab("Data", [DataTable("a")])])])');
  const html = render(result);
  assert.equal((html.match(/<table/g) || []).length, 1);
  assert.match(html, />Share<\/th>/);
  assert.match(html, />Others<\/td>/);
  assert.match(html, />20%<\/td>/);
  assert.match(html, /role="tab"/);
});

test("data and copy preserve shares and the full denominator for the same snapshot", async () => {
  const table = analysisTable(previewAnalysis);
  assert.equal(table.rows.reduce((sum, row) => sum + row.value, 0), previewAnalysis.dataset.total);
  const text = await exportTurn([{role: "assistant", content: [{type: "tool-call", toolCallId: "a", toolName: "report", args: {}, result: previewAnalysis}]}], 0);
  assert.match(text, /Share/);
  assert.match(text, /Others\t200\t20%/);
  assert.equal((text.match(/Others/g) || []).length, 1);
  assert.doesNotMatch(text, /\t—/);
});

test("partial coverage stays visible and never acquires a share column", () => {
  const result = {...previewAnalysis, dataset: {...previewAnalysis.dataset, scope: {...previewAnalysis.dataset.scope, coverage: "partial"}}, presentation: {type: "table", task: "composition"}};
  const html = renderToStaticMarkup(createElement(AnalysisResult, {result}));
  assert.match(html, /Partial coverage/);
  assert.equal(analysisTable(result).columns.some((col) => col.name === "share"), false);
});

test("method notes form one compact group after the result while warnings stay readable", () => {
  const result = {...previewAnalysis, warnings: ["Observed periods only.", "Boundary period is partial.", "Observed periods only."]};
  const html = renderToStaticMarkup(createElement(AnalysisResult, {result}));
  assert.equal((html.match(/class="wulin-agent-supporting-text wulin-agent-result-notes"/g) || []).length, 1);
  assert.equal((html.match(/Observed periods only\./g) || []).length, 1);
  assert.ok(html.indexOf("wulin-agent-chart__composition") < html.indexOf("Observed periods only."));
  assert.doesNotMatch(html, /wulin-agent-notice is-warning/);
});

test("empty analysis uses text and scope without a chart card, table or zero summary", async () => {
  const result = {...previewAnalysis, dataset: {...previewAnalysis.dataset, rows: [], group_count: 0, total: 0, selected_total: 0,
    selection: {returned: 0, limited: false}, scope: {...previewAnalysis.dataset.scope, summary: "Confirmed · February 2027"}},
  presentation: {type: "table", task: "comparison", reason: "empty_data"}, warnings: ["Reporting completeness is unknown."]};
  const html = renderToStaticMarkup(createElement(AnalysisResult, {result}));
  assert.match(html, /wulin-agent-empty-result/);
  assert.match(html, /No matching records\./);
  assert.match(html, /Confirmed · February 2027/);
  assert.match(html, /Reporting completeness is unknown/);
  assert.doesNotMatch(html, /<h3|<table|class="wulin-agent-analysis"|Total: 0|wulin-agent-chart__/);
  const text = await exportTurn([{role: "assistant", content: [{type: "tool-call", toolCallId: "empty", toolName: "report", args: {}, result}]}], 0);
  assert.match(text, /No matching records\./);
  assert.doesNotMatch(text, /Total: 0|Category\t|Share\t/);
});

test("historical warning notices retain Markdown without the oversized notice block", () => {
  const html = render(compose('root = Stack([Notice("warning", "**Check** coverage"), Analysis("a")])'));
  assert.match(html, /role="alert"/);
  assert.match(html, /<strong>Check<\/strong>/);
  assert.match(html, /wulin-agent-result-notes/);
  assert.doesNotMatch(html, /wulin-agent-notice is-warning/);
});
