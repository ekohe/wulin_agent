import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile, readdir} from "node:fs/promises";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {RecordResult, AnalysisResult, ResponseSurface, ChartResult} from "../../packages/response-ui/src/index.js";
import {isAnalysisResult} from "../../packages/response-ui/src/core.js";
import {previewAnalysis} from "../../app/javascript/wulin_agent/ui/preview/previewData";
import {createTurnParts} from "../../app/javascript/wulin_agent/turnParts";

test("portable entry renders canonical data without agent providers or browser globals", () => {
  assert.equal(isAnalysisResult(previewAnalysis), true);
  const html = renderToStaticMarkup(createElement(ResponseSurface, {}, createElement(AnalysisResult, {result: previewAnalysis})));
  assert.match(html, /wulin-response-ui/);
  assert.match(html, /wulin-agent-chart/);
  assert.doesNotMatch(html, /NaN|undefined/);
  assert.match(renderToStaticMarkup(createElement(ChartResult, {result: {type: "bar", data: []}})), /No data to chart/);
});

test("created record is a single data row and preserves zero, false and snapshot provenance", () => {
  const result = {success: true, receipt: {version: 1, operation: "create", resource: "Item", id: 12}, record: {version: 1, state: "saved", fields: [
    {name: "name", label: "Name", value: "Camera", requested: true},
    {name: "quantity", label: "Quantity", value: 0, requested: true},
    {name: "active", label: "Active", value: false, requested: true},
    {name: "id", label: "ID", value: 12, requested: false},
  ]}};
  const html = renderToStaticMarkup(createElement(RecordResult, {result}));
  assert.match(html, /<tbody><tr><td>12<\/td><td>Camera<\/td><td>0<\/td><td>false<\/td><\/tr><\/tbody>/);
  assert.match(html, /aria-label="Saved values"/);
  assert.doesNotMatch(html, /<dl|Other saved fields/);
});

test("portable package cannot import host APIs, chat runtime, theme or approval implementation", async () => {
  async function walk(dir) {
    for (const file of await readdir(dir, {withFileTypes: true})) {
      const path = `${dir}/${file.name}`;
      if (file.isDirectory()) await walk(path);
      else if (/\.[jt]sx?$/.test(file.name)) {
        const text = await readFile(path, "utf8");
        assert.doesNotMatch(text, /@assistant-ui|wulin_agent\/|fetch\(|getElementById|ui\/primitives|\.\.\/\.\.\/\.\.\//, path);
      }
    }
  }
  await walk("packages/response-ui/src");
});

test("streamed notes preserve completed tool result identity for memoized visualizations", () => {
  const turn = createTurnParts();
  turn.addToolCall({type: "tool-call", toolCallId: "analysis", result: previewAnalysis});
  const first = turn.content()[0].result;
  for (let i = 0; i < 20; i++) {
    turn.appendText("note ");
    assert.equal(turn.content()[0].result, first);
  }
});


test("narrow layouts preserve charts instead of silently replacing them with a table", async () => {
  const {default: postcss} = await import("postcss");
  const css = postcss.parse(await readFile("packages/response-ui/styles.css", "utf8"));
  css.walkRules((rule) => {
    if (rule.selector.includes("wulin-agent-chart")) rule.walkDecls("display", (decl) => assert.notEqual(decl.value, "none"));
  });
});


test("new records expose populated saved defaults while empty fields stay collapsed", async () => {
  const {recordFields} = await import("../../packages/response-ui/src/core.js");
  const result = {success: true, receipt: {version: 1, operation: "create", resource: "Item", id: 14}, record: {version: 1, state: "saved", fields: [
    {name: "name", label: "Name", value: "Camera", requested: true},
    {name: "quantity", label: "Quantity", value: 0},
    {name: "active", label: "Active", value: false},
    {name: "status", label: "Status", value: "available"},
    {name: "notes", label: "Notes", value: null},
    {name: "alias", label: "Alias", value: "  "},
    {name: "tags", label: "Tags", value: []},
    {name: "config", label: "Config", value: {}},
  ]}};
  assert.deepEqual(recordFields(result).map((f) => f.name), ["name", "quantity", "active", "status"]);
  const html = renderToStaticMarkup(createElement(RecordResult, {result}));
  assert.match(html, /<tbody><tr><td>14<\/td><td>Camera<\/td><td>0<\/td><td>false<\/td><td>available<\/td>/);
  assert.match(html, /Empty fields: Notes, Alias, Tags, Config\./);
  assert.equal((html.match(/<table/g) || []).length, 1);
  assert.doesNotMatch(html, /<details/);
  const update = {...result, receipt: {...result.receipt, operation: "update"}};
  assert.deepEqual(recordFields(update).map((f) => f.name), ["name"]);
});



test("explicitly cleared fields remain visible alongside false and zero defaults", async () => {
  const {recordFields} = await import("../../packages/response-ui/src/core.js");
  const result = {success: true, receipt: {version: 1, operation: "create", resource: "Item", id: 14}, record: {version: 1, state: "saved", fields: [
    {name: "name", label: "Name", value: " ", requested: true},
    {name: "flag", label: "Flag", value: false},
    {name: "amount", label: "Amount", value: 0},
    {name: "notes", label: "Notes", value: null},
  ]}};
  assert.deepEqual(recordFields(result).map((f) => f.name), ["name", "flag", "amount"]);
  const html = renderToStaticMarkup(createElement(RecordResult, {result}));
  assert.match(html, /Empty fields: Notes\./);
  assert.equal((html.match(/<table/g) || []).length, 1);
});
