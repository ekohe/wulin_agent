import {test} from "node:test";
import assert from "node:assert/strict";
import {responsePlan} from "../../app/javascript/wulin_agent/responsePlan";
import {exportTurn} from "../../app/javascript/wulin_agent/turnPresentation";
const grid = {display: "grid", columns: [{name: "id"}, {name: "name"}], rows: [[1, "Old row"]], total: 1};
const receipt = {success: true, receipt: {version: 1, operation: "create", resource: "Equipment", id: 12}};
const call = (id, toolName, result, args = {}) => ({type: "tool-call", toolCallId: id, toolName, result, args});
const create = () => call("write", "create_record", receipt, {attributes: {name: "Camera", active: false}});

test("legacy preparation grids do not become a create answer or clipboard content", async () => {
  const parts = [call("lookup", "list_records", grid), create()];
  const plan = responsePlan(parts);
  assert.equal(plan.entry("lookup").role, "diagnostic");
  assert.equal(plan.sources.length, 1);
  assert.equal(plan.sources[0].record.state, "submitted");
  const text = await exportTurn([{role: "assistant", content: parts}], 0);
  assert.match(text, /Camera/);
  assert.match(text, /Active: false/);
  assert.match(text, /Submitted values/);
  assert.doesNotMatch(text, /Old row/);
});

test("explicit requested lists remain answers in mixed read/write turns", async () => {
  const parts = [call("list", "list_records", {...grid, response: {version: 1, role: "answer"}}), create()];
  assert.equal(responsePlan(parts).sources.length, 2);
  assert.match(await exportTurn([{role: "assistant", content: parts}], 0), /Old row/);
});

test("context-only data stays in diagnostics even without a mutation", () => {
  assert.equal(responsePlan([call("lookup", "lookup", {...grid, response: {version: 1, role: "context"}})]).sources.length, 0);
});

test("table view and export use requested columns while retaining internal IDs", async () => {
  const parts = [call("query", "list_records", {...grid, visible_fields: ["name"]})];
  assert.deepEqual(responsePlan(parts).sources[0].columns, [{name: "name"}]);
  assert.equal(grid.columns.length, 2);
  assert.equal(await exportTurn([{role: "assistant", content: parts}], 0), "name\nOld row");
});

test("metric totals, zero and saved record defaults are exported as canonical values", async () => {
  const saved = {...receipt, record: {version: 1, state: "saved", fields: [
    {name: "name", label: "Name", value: "Camera", requested: true},
    {name: "active", label: "Active", value: false},
  ]}};
  const text = await exportTurn([{role: "assistant", content: [call("save", "create_record", saved)]}], 0);
  assert.match(text, /Saved values/); assert.match(text, /Active: false/);
  assert.equal(await exportTurn([{role: "assistant", content: [call("count", "list_records", {display: "metric", version: 1, title: "Matching records", value: 0})]}], 0), "Matching records: 0");
});

test("empty results and metric copies preserve actual filter scope", async () => {
  const scope = {source: "resources", filters: [{column: "active", label: "Active", operator: "equals", value: false}]};
  const parts = [call("count", "list_records", {display: "metric", version: 1, title: "Resources", value: 0, scope})];
  const text = await exportTurn([{role: "assistant", content: parts}], 0);
  assert.match(text, /Resources: 0/); assert.match(text, /Active = false/);
  const empty = await exportTurn([{role: "assistant", content: [call("empty", "list_records", {...grid, rows: [], total: 0, scope})]}], 0);
  assert.match(empty, /Active = false/); assert.doesNotMatch(empty, /Old row/);
  assert.match(empty, /No matching records/);
});

test("a corrected context read stays in diagnostics while its real trace is preserved", () => {
  const failed = call("bad", "list_records", {error: "Missing value"}, {controller: "items", result_role: "context", filters: [{column: "name", operator: "starts_with"}]});
  const corrected = call("ok", "list_records", {...grid, response: {version: 1, kind: "data", role: "context"}}, {...failed.args, filters: [{column: "name", operator: "starts_with", value: "Camera"}]});
  const plan = responsePlan([failed, corrected, create()]);
  assert.equal(plan.entry("bad").role, "diagnostic");
  assert.equal(plan.tools[0].result.error, "Missing value");
  assert.equal(plan.sources.length, 1);
  for (const args of [
    {...corrected.args, controller: "another_resource"},
    {...corrected.args, filters: [{column: "other", operator: "starts_with", value: "Camera"}]},
    {...corrected.args, filters: []},
  ]) assert.equal(responsePlan([failed, {...corrected, args}, create()]).entry("bad").role, "error");
  assert.equal(responsePlan([failed, create()]).entry("bad").role, "error");
  const answer = {...failed, args: {...failed.args, result_role: "answer"}};
  assert.equal(responsePlan([answer, corrected, create()]).entry("bad").role, "error");
  const write = {...failed, toolName: "update_record"};
  assert.equal(responsePlan([write, {...corrected, toolName: "update_record"}, create()]).entry("bad").role, "error");
});
