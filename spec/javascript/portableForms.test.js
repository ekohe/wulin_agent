import {test} from "node:test";
import assert from "node:assert/strict";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {DraftPanel, ResultView} from "../../packages/response-ui/src/index.js";
import {canConfirmDraft, sameFormValues, setFormValue, parseFieldValue, formFields, createResultRegistry, resultText, isEditDraft} from "../../packages/response-ui/src/core.js";

const draft = () => ({display: "edit_draft", version: 1, id: "request-1", title: "Review resource settings", revision: 2, validated_revision: 2,
  status: "validated", values: {threshold: 0, enabled: false, allowance: "90071992547409.93"}, field_errors: {}, changes: [],
  form: {version: 1, schema: {type: "object", properties: {threshold: {type: "integer", title: "Threshold"}, enabled: {type: "boolean", title: "Enabled"}, allowance: {type: "string", format: "decimal", title: "Allowance"}}, required: ["threshold", "enabled", "allowance"]}}});

test("portable draft views use native controls without host providers or HTTP", () => {
  const snapshot = draft(); snapshot.status = "draft";
  const html = renderToStaticMarkup(createElement(DraftPanel, {draft: snapshot, values: snapshot.values, busy: false, loaded: true, onChange() {}, onAction() {}}));
  assert.match(html, /<input/);
  assert.match(html, /<select/);
  assert.match(html, /90071992547409\.93/);
  assert.match(html, /Validate and preview/);
  assert.doesNotMatch(html, />Confirm changes<|wulin-ui-button|csrf|edit_drafts|Invalid Date/);
});

test("confirmation binds semantic values and revision, including reordered object keys", () => {
  const snapshot = draft();
  assert.equal(canConfirmDraft(snapshot, {allowance: snapshot.values.allowance, enabled: false, threshold: 0}), true);
  assert.equal(canConfirmDraft({...snapshot, validated_revision: 1}, snapshot.values), false);
  assert.equal(canConfirmDraft(snapshot, {...snapshot.values, enabled: true}), false);
  assert.equal(canConfirmDraft({...snapshot, field_errors: {allowance: "Invalid"}}, snapshot.values), false);
  assert.equal(sameFormValues([0, false], [false, 0]), false);
});

test("numeric editing cannot silently round data or coerce decimal-string money", () => {
  assert.equal(parseFieldValue({type: "number"}, "0.10000000000000000001"), "0.10000000000000000001");
  assert.equal(parseFieldValue({type: "integer"}, "9007199254740993"), "9007199254740993");
  assert.equal(parseFieldValue({type: "string", format: "decimal"}, "90071992547409.93"), "90071992547409.93");
  assert.equal(parseFieldValue({type: "integer"}, "0"), 0);
  const original = {};
  const next = setFormValue(original, ["__proto__", "nested"], false);
  assert.equal(Object.hasOwn(next, "__proto__"), true);
  assert.equal(next.__proto__.nested, false);
  assert.equal({}.nested, undefined);
});

test("malformed descriptors choose the host fallback instead of crashing a historical view", () => {
  for (const schema of [{type: "object", properties: {field: null}}, {type: "object", properties: [], required: []},
    {type: "object", properties: {field: {type: "string"}}, required: {}},
    {type: "object", properties: {field: {type: "string"}}, required: ["unknown"]}]) {
    assert.equal(formFields({version: 1, schema}, {}), null);
  }
});

test("explicit result registry pairs views and copy without tool-name inference", () => {
  const snapshot = draft();
  const registry = createResultRegistry({draft: {validate: isEditDraft, toText: resultText, View: ({result}) => createElement("p", null, result.title)}});
  const answer = {version: 1, id: "a", kind: "draft", role: "answer", payload: snapshot};
  const context = {...answer, id: "c", role: "context"};
  assert.deepEqual(registry.plan([answer, context]).answers, [answer]);
  assert.match(registry.exportText(answer), /revision 2/);
  assert.equal(renderToStaticMarkup(createElement(ResultView, {envelope: context, registry})), "");
  assert.throws(() => registry.exportText(context), /Context/);
  assert.throws(() => registry.plan([answer, answer]), /unique/);
  assert.throws(() => registry.resolve({...answer, kind: "unregistered"}), /Unsupported/);
  assert.throws(() => registry.resolve({...answer, components: {}}), /Unsupported/);
  assert.throws(() => registry.resolve({...answer, payload: []}), /Unsupported/);
});
