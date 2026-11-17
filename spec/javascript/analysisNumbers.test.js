import {test} from "node:test";
import assert from "node:assert/strict";
import {normalizeResultNumbers} from "../../packages/response-ui/src/core.js";
import {isAnalysisResult} from "../../app/javascript/wulin_agent/analysisResult";
import {toAssistantUiMessages} from "../../app/javascript/wulin_agent/messageMapper";
import {streamResponse} from "../../app/javascript/wulin_agent/runtime/streamResponse";
import {previewAnalysis} from "../../app/javascript/wulin_agent/ui/preview/previewData";

function decimalSnapshot() {
  const snapshot = structuredClone(previewAnalysis);
  for (const row of snapshot.dataset.rows) row.value = `${row.value}.0`;
  for (const key of ["total", "selected_total"]) snapshot.dataset[key] = `${snapshot.dataset[key]}.0`;
  const composition = snapshot.presentation.composition;
  composition.denominator = `${composition.denominator}.0`;
  for (const part of composition.parts) { part.value = `${part.value}.0`; part.share = String(part.share); }
  return snapshot;
}

test("stored decimal analyses normalize known numeric fields without rewriting source metadata", () => {
  const saved = decimalSnapshot();
  saved.dataset.scope.reference = "001234";
  const normalized = normalizeResultNumbers(saved);
  assert.equal(isAnalysisResult(saved), false);
  assert.equal(isAnalysisResult(normalized), true);
  assert.equal(normalized.dataset.scope.reference, "001234");
  assert.equal(typeof saved.dataset.rows[0].value, "string");
  assert.equal(normalizeResultNumbers(saved), normalized);
  const nested = normalizeResultNumbers({display: "openui", version: 1, sources: {a: saved}});
  assert.equal(nested.sources.a, normalized);
});

test("unsafe, malformed and precision-losing decimal strings remain invalid", () => {
  for (const value of [" ", "95000 CNY", "Infinity", "1e400", "9007199254740993", "0.10000000000000000001", "0x10", "01"]) {
    const snapshot = decimalSnapshot(); snapshot.dataset.rows[0].value = value;
    const normalized = normalizeResultNumbers(snapshot);
    assert.equal(normalized.dataset.rows[0].value, value);
    assert.equal(isAnalysisResult(normalized), false);
  }
  const draft = {display: "edit_draft", version: 1, values: {money: "90071992547409.93"}};
  assert.equal(normalizeResultNumbers(draft), draft);
});

test("history and streamed analysis results share decimal read compatibility", async () => {
  const snapshot = decimalSnapshot();
  const [message] = toAssistantUiMessages([{id: 1, role: "assistant", content: "", metadata: {
    tool_calls: [{id: "a", name: "report", arguments: {}}],
    tool_results: [{id: "a", name: "report", result: snapshot}],
  }}]);
  assert.equal(isAnalysisResult(message.content[0].result), true);
  const body = new ReadableStream({start(controller) {
    controller.enqueue(new TextEncoder().encode(`b:${JSON.stringify({toolCallId: "a", toolName: "report"})}\na:${JSON.stringify({toolCallId: "a", result: snapshot})}\n[DONE]\n`));
    controller.close();
  }});
  let last;
  for await (const update of streamResponse(body)) last = update;
  assert.equal(isAnalysisResult(last.content[0].result), true);
});

test("native numeric snapshots cannot bypass range checks applied to decimal strings", () => {
  for (const value of [Number.MAX_SAFE_INTEGER + 1, Infinity, NaN]) {
    const snapshot = structuredClone(previewAnalysis);
    snapshot.presentation = {type: "bar"};
    snapshot.dataset.rows[0].value = value;
    assert.equal(isAnalysisResult(normalizeResultNumbers(snapshot)), false);
    const totals = structuredClone(previewAnalysis);
    totals.presentation = {type: "bar"};
    totals.dataset.total = value;
    assert.equal(isAnalysisResult(normalizeResultNumbers(totals)), false);
  }
});

test("malformed historical composition parts fail validation without throwing", () => {
  const snapshot = structuredClone(previewAnalysis);
  snapshot.presentation.composition.parts[0] = null;
  assert.equal(isAnalysisResult(snapshot), false);
});
