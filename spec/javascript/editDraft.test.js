import {test} from "node:test";
import assert from "node:assert/strict";
import {canConfirmDraft, isEditDraft} from "../../app/javascript/wulin_agent/editDraft";
import {toAssistantUiMessages} from "../../app/javascript/wulin_agent/messageMapper";

const draft = {display: "edit_draft", version: 1, id: "opaque-id", title: "Edit example", status: "validated", revision: 2, validated_revision: 2,
  form: {version: 1, schema: {type: "object", properties: {amount: {type: "string", title: "Amount (CNY)"}}, required: ["amount"]}},
  values: {amount: "90071992547409.93"}, base_values: {amount: "10.00"}, field_errors: {},
  changes: [{field: "amount", label: "Amount (CNY)", before: "10.00", after: "90071992547409.93"}]};

test("only the exact validated revision can be confirmed", () => {
  assert.equal(isEditDraft(draft), true);
  assert.equal(canConfirmDraft(draft, draft.values), true);
  assert.equal(canConfirmDraft({...draft, revision: 3}, draft.values), false);
  assert.equal(canConfirmDraft(draft, {amount: "12.00"}), false);
  for (const status of ["draft", "committed", "cancelled", "expired"]) assert.equal(canConfirmDraft({...draft, status}, draft.values), false);
});

test("unsupported draft formats and unsafe value shapes fail closed", () => {
  for (const value of [null, {...draft, version: 2}, {...draft, status: "unknown"}, {...draft, values: {amount: {cents: 10}}}, {...draft, revision: -1}]) {
    assert.equal(Boolean(isEditDraft(value)), false);
  }
});

test("stored tool results preserve draft references and exact money strings", () => {
  const [message] = toAssistantUiMessages([{role: "assistant", content: "", metadata: {
    tool_calls: [{id: "prepare", name: "prepare_change", arguments: {}}],
    tool_results: [{id: "prepare", name: "prepare_change", result: draft}],
  }}]);
  assert.equal(message.content[0].result.values.amount, "90071992547409.93");
  assert.equal(message.content[0].result.id, draft.id);
});
