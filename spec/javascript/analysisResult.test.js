import {test} from "node:test";
import assert from "node:assert/strict";
import {isAnalysisResult, analysisChart, analysisTable} from "../../app/javascript/wulin_agent/analysisResult";
import {toAssistantUiMessages} from "../../app/javascript/wulin_agent/messageMapper";
import {streamResponse} from "../../app/javascript/wulin_agent/runtime/streamResponse";

const result = {display: "analysis", version: 1, title: "Example", dataset: {
  dimension: {name: "customer", label: "Customer", type: "nominal"},
  measure: {name: "count", label: "Records", additive: true},
  rows: [{id: "a", label: "Same", value: 2}, {id: "b", label: "Same", value: 3}],
  scope: {source: "example", coverage: "complete", description: "All authorized records"},
  group_count: 2, selection: {returned: 2, limited: false},
}, presentation: {type: "bar", task: "ranking", reason: "task_default"}};

test("analysis charts and tables preserve identities, values and scope", () => {
  assert.equal(isAnalysisResult(result), true);
  const chart = analysisChart(result);
  assert.equal(chart.orientation, "horizontal");
  assert.deepEqual(chart.data.map((point) => point.key), ["a", "b"]);
  assert.deepEqual(chart.data.map((point) => point.label), ["Same [a]", "Same [b]"]);
  assert.equal(chart.data_scope, result.dataset.scope.description);
  assert.deepEqual(analysisTable(result).rows, result.dataset.rows);
});

test("table-only and text-only decisions cannot create charts", () => {
  for (const type of ["table", "text"]) assert.equal(analysisChart({...result, presentation: {type}}), null);
});

test("unknown versions, malformed rows and missing metadata fail safely", () => {
  assert.equal(isAnalysisResult({...result, version: 2}), false);
  assert.equal(isAnalysisResult({...result, dataset: {...result.dataset, selection: null}}), false);
  assert.equal(isAnalysisResult({...result, dataset: {...result.dataset, rows: [{id: "a", label: "A", value: Infinity}]}}), false);
  assert.equal(isAnalysisResult({...result, dataset: {...result.dataset, rows: [{id: "a", label: "A", value: 1}, {id: "a", label: "B", value: 2}]}}), false);
});

test("time axes use actual timestamps rather than equidistant category positions", () => {
  const value = {...result, presentation: {type: "line"}, dataset: {...result.dataset,
    dimension: {type: "temporal"}, rows: [{id: "2026-10-01", label: "Oct 1", value: 1}, {id: "2026-11-05", label: "Nov 5", value: 2}]}};
  const chart = analysisChart(value);
  assert.equal(chart.time_axis, true);
  assert.equal(chart.data[1].time - chart.data[0].time, 35 * 86400000);
});

test("analysis results survive streaming and conversation replay without re-querying", async () => {
  const lines = [
    'b:{"toolCallId":"analysis-1","toolName":"analyze_grid"}',
    'c:{"controller":"people","group_by":"job"}',
    `a:${JSON.stringify({toolCallId: "analysis-1", result})}`,
  ];
  const body = new ReadableStream({start(controller) {
    controller.enqueue(new TextEncoder().encode(lines.join("\n") + "\n"));
    controller.close();
  }});
  let update;
  for await (update of streamResponse(body));
  assert.deepEqual(update.content[0].result, result);
  const [message] = toAssistantUiMessages([{role: "assistant", content: "", metadata: {
    tool_calls: [{id: "analysis-1", name: "analyze_grid", arguments: {controller: "people", group_by: "job"}}],
    tool_results: [{id: "analysis-1", name: "analyze_grid", result}],
  }}]);
  assert.deepEqual(message.content[0].result, result);
});

const donut = {...result, dataset: {...result.dataset,
  measure: {...result.dataset.measure, partitioned: true},
  rows: [result.dataset.rows[1]], total: 5, selected_total: 3,
  selection: {returned: 1, limited: true}}, presentation: {type: "donut", composition: {
  basis: "matching_scope", denominator: 5, parts: [
    {...result.dataset.rows[1], kind: "entity", share: 0.6},
    {id: "__remainder__", label: "Others", value: 2, share: 0.4, kind: "remainder", group_count: 1},
  ],
}}};

test("donut draws explicit host parts with the full denominator, without mutating the top N", () => {
  const chart = analysisChart(donut);
  assert.equal(chart.type, "donut");
  assert.deepEqual(chart.data.map((p) => p.value), [3, 2]);
  assert.equal(chart.composition.denominator, 5);
  assert.equal(donut.dataset.rows.length, 1);
  const [replayed] = toAssistantUiMessages([{role: "assistant", content: "", metadata: {
    tool_calls: [{id: "donut", name: "analyze_grid", arguments: {}}],
    tool_results: [{id: "donut", name: "analyze_grid", result: donut}],
  }}]);
  assert.deepEqual(analysisChart(replayed.content[0].result), chart);
});

test("persisted donuts reject missing or contradictory denominators, parts and shares", () => {
  for (const composition of [undefined,
    {...donut.presentation.composition, denominator: 3},
    {...donut.presentation.composition, parts: [donut.presentation.composition.parts[0]]},
    {...donut.presentation.composition, parts: donut.presentation.composition.parts.map((p) => ({...p, share: 1}))},
    {...donut.presentation.composition, parts: donut.presentation.composition.parts.map((p) => ({...p, id: "same"}))},
  ]) assert.equal(isAnalysisResult({...donut, presentation: {...donut.presentation, composition}}), false);
  assert.equal(isAnalysisResult({...donut, dataset: {...donut.dataset, scope: {...donut.dataset.scope, coverage: "partial"}}}), false);
});

test('composition tables preserve the full denominator, Others and shares',()=>{
  const table=analysisTable(donut,{composition:true});
  assert.deepEqual(table.rows.map(row=>[row.label,row.value,row.share]),[['Same',3,'60%'],['Others',2,'40%']]);
  assert.equal(table.rows.reduce((sum,row)=>sum+row.value,0),donut.dataset.total);
  assert.deepEqual(analysisTable(donut).rows,table.rows);
  assert.deepEqual(analysisTable(donut,{composition:false}).rows,donut.dataset.rows);
});
