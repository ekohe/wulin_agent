import {test} from "node:test";
import assert from "node:assert/strict";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {StructuredForm} from "../../app/javascript/wulin_agent/components/StructuredForm";
import {formFields, parseChoiceValue} from "../../app/javascript/wulin_agent/structuredForm";
import {isAnalysisResult} from "../../app/javascript/wulin_agent/analysisResult";
import {canConfirmDraft} from "../../app/javascript/wulin_agent/editDraft";
import {previewAnalysis, createPreviewDraft, previewDraftAction} from "../../app/javascript/wulin_agent/ui/preview/previewData";

test("forms preserve invalid choices, false, zero and decimal strings", () => {
  const form = {version: 1, schema: {type: "object", properties: {
    choice: {type: "integer", enum: [0, 1]}, enabled: {type: "boolean"},
    role: {type: "string", enum: ["Reader"]}, amount: {type: "string", format: "decimal"},
  }}};
  const value = {choice: 0, enabled: false, role: "Unknown", amount: "12.30"};
  const fields = formFields(form, value);
  const html = renderToStaticMarkup(createElement(StructuredForm, {fields, value, onChange() {}}));
  assert.match(html, /12.30/);
  assert.match(html, /false/);
  assert.match(html, /Unknown · unsupported option/);
  assert.match(html, /aria-invalid="true"/);
  assert.match(html, /role="combobox"/);
  assert.equal(parseChoiceValue(fields[0], "0", {preserveEmpty: true}), 0);
  assert.equal(parseChoiceValue(fields[1], "1", {preserveEmpty: true}), false);
  assert.equal(parseChoiceValue(fields[0], "", {preserveEmpty: true}), null);
});

test("preview examples use canonical contracts and review is tied to the edited values", () => {
  assert.equal(isAnalysisResult(previewAnalysis), true);
  const draft = createPreviewDraft();
  const values = {...draft.values, budget: "14000.50", active: false};
  const review = previewDraftAction(draft, values, "validate");
  assert.equal(canConfirmDraft(review, values), true);
  assert.equal(canConfirmDraft(review, {...values, budget: "14000.51"}), false);
  assert.equal(review.changes[0].before, "12500.00");
  assert.equal(review.changes[0].after, "14000.50");
  assert.equal(previewDraftAction(review, values, "commit").status, "committed");
  assert.equal(draft.status, "draft");
});

test("generated utilities cannot reset the host or share Tailwind internals", async () => {
  const {readFile} = await import("node:fs/promises");
  const {default: postcss} = await import("postcss");
  const {default: selectorParser} = await import("postcss-selector-parser");
  const css = await readFile("app/assets/stylesheets/wulin_agent/_ui.generated.scss", "utf8");
  assert.doesNotMatch(css, /--tw-|@import/);
  postcss.parse(css).walkRules((rule) => {
    for (let parent = rule.parent; parent; parent = parent.parent) {
      if (parent.type === "rule" || parent.type === "atrule" && parent.name.endsWith("keyframes")) return;
    }
    selectorParser((selectors) => selectors.each((selector) => {
      assert.equal(selector.first.type, "id", rule.selector);
      assert.equal(selector.first.value, "wulin-agent-root", rule.selector);
    })).processSync(rule.selector);
  });
});

test("approval proposals show field labels and user values instead of raw tool JSON", async () => {
  const {ApprovalCard} = await import("../../app/javascript/wulin_agent/components/ApprovalCard");
  const html = renderToStaticMarkup(createElement(ApprovalCard, {
    toolName: "create_record", args: {controller: "people", attributes: {first_name: "Maxx", job: "Developer"}},
    approval: {form: {version: 1, schema: {type: "object", properties: {
      controller: {type: "string", title: "Resource", readOnly: true}, attributes: {type: "object", properties: {
        first_name: {type: "string", title: "First name"}, job: {type: "string", title: "Job", enum: ["Developer", "Designer"]},
      }},
    }}}}, respondToApproval() {},
  }));
  assert.match(html, /Create record/);
  assert.match(html, /First name/);
  assert.match(html, /Maxx/);
  assert.match(html, /Developer/);
  assert.doesNotMatch(html, /<pre|>controller<|>attributes</);
});

test("explicit schema order survives JSONB object-key reordering", () => {
  const schema = {type: "object", properties: {job: {type: "string"}, first_name: {type: "string"}}, "x-field-order": ["first_name", "job"]};
  const value = {job: "Developer", first_name: "Preview"};
  assert.deepEqual(formFields({version: 1, schema}, value).map((field) => field.path[0]), ["first_name", "job"]);
  for (const order of [["job", "job"], ["missing", "job"], "first_name"]) {
    assert.equal(formFields({version: 1, schema: {...schema, "x-field-order": order}}, value), null);
  }
});
