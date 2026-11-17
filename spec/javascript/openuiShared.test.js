import {test} from "node:test";
import assert from "node:assert/strict";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {OpenUILayout, RenderBoundary, createResponseLibrary, useResultSource} from "../../packages/response-ui/src/openui/index.js";
import {inspectPresentation, inspectProgram, LIBRARY_ID} from "../../packages/response-ui/src/openui/contract-entry.js";

const analysis = {
  display: "analysis", version: 1, title: "Shared analysis",
  dataset: {dimension: {type: "nominal", label: "Group"}, measure: {label: "Count"}, scope: {description: "Owned scope"}, rows: [{id: "a", label: "A", value: 2}], total: 2, group_count: 1, selection: {returned: 1, limited: false}},
  presentation: {type: "table"},
};
const draft = {display: "edit_draft", version: 1, id: "draft", title: "Review", status: "draft", revision: 0, changes: [], field_errors: {}, values: {amount: "90071992547409.99"}, form: {version: 1, schema: {type: "object", properties: {amount: {type: "string", format: "decimal"}}}}};

test("shared OpenUI library composes source views and injected host controllers without Wulin", () => {
  const library = createResponseLibrary({DraftEditor: ({props}) => createElement("output", null, useResultSource(props.source).values.amount)});
  const result = {display: "openui", version: 1, library: LIBRARY_ID,
    ui: 'root = Stack([Tabs([Tab("Facts", [Summary("a"), DataTable("a")]), Tab("Review", [DraftEditor("d"), DraftHelp("d")])])])', sources: {a: analysis, d: draft}};
  const inspection = inspectPresentation(result);
  assert.equal(inspection.valid, true);
  const html = renderToStaticMarkup(createElement(OpenUILayout, {responseId: "shared", result, inspection, library}));
  assert.match(html, /role="tablist"/);
  assert.match(html, /Owned scope/);
  assert.match(html, /<table/);
  assert.match(html, /<output>90071992547409.99<\/output>/);
  assert.match(html, /How this works/);
  assert.doesNotMatch(html, /wulin_agent\/edit_drafts/);
});

test("unbound host interactions fail into the render boundary rather than impersonating a usable editor", () => {
  const result = {display: "openui", version: 1, library: LIBRARY_ID,
    ui: 'root = Stack([DraftEditor("d")])', sources: {d: draft}};
  assert.throws(() => renderToStaticMarkup(createElement(OpenUILayout, {
    responseId: "unbound", result, inspection: inspectPresentation(result), library: createResponseLibrary(),
  })), /host has not connected/);
});

test("partial streaming layouts do not dereference unfinished tabs or metrics", () => {
  const library = createResponseLibrary();
  for (const ui of ['root = Stack([Metric(', 'root = Stack([Tabs([Tab("Details", [Metric(', 'root = Stack([Tabs(']) {
    const result = {display: "openui", version: 1, library: LIBRARY_ID, streaming: true, ui, sources: {a: analysis}};
    const inspection = inspectProgram(ui, result.sources, {streaming: true});
    const html = renderToStaticMarkup(createElement(OpenUILayout, {responseId: ui, result, inspection, library}));
    assert.match(html, /disabled=""|Composing response/);
  }
});

test("stream failures recover on new input or completion without resetting healthy layouts", () => {
  const errors = [];
  const boundary = new RenderBoundary({revision: 'partial', streaming: true, onFailure: () => errors.push('failed')});
  boundary.state = {...boundary.state, ...RenderBoundary.getDerivedStateFromError()};
  const warn = console.warn;
  console.warn = () => {};
  try { boundary.componentDidCatch(new Error('partial')); } finally { console.warn = warn; }
  assert.deepEqual(errors, []);
  assert.equal(RenderBoundary.getDerivedStateFromProps({revision: 'partial'}, boundary.state), null);
  assert.equal(RenderBoundary.getDerivedStateFromProps({revision: 'more input'}, boundary.state).failed, false);
  assert.equal(RenderBoundary.getDerivedStateFromProps({revision: null}, boundary.state).failed, false);
  boundary.props = {...boundary.props, streaming: false};
  console.warn = () => {};
  try { boundary.componentDidCatch(new Error('complete')); } finally { console.warn = warn; }
  assert.deepEqual(errors, ['failed']);
});

test("completed renderer failures reset for a new immutable snapshot even when response identity is reused", () => {
  const failed = {ui: "old"}, retry = {ui: "corrected"};
  const boundary = new RenderBoundary({revision: failed});
  boundary.state = {...boundary.state, ...RenderBoundary.getDerivedStateFromError()};
  assert.equal(RenderBoundary.getDerivedStateFromProps({revision: failed}, boundary.state), null);
  assert.equal(RenderBoundary.getDerivedStateFromProps({revision: retry}, boundary.state).failed, false);
});
