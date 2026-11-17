import {test} from "node:test";
import assert from "node:assert/strict";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {EditDraft} from "../../app/javascript/wulin_agent/components/EditDraft";
import {StructuredForm} from "../../app/javascript/wulin_agent/components/StructuredForm";
import {DraftPanel} from "../../app/javascript/wulin_agent/components/DraftPanel";
import {ApprovalCard} from "../../app/javascript/wulin_agent/components/ApprovalCard";

const result = {
  display: "edit_draft",
  version: 1,
  id: "draft",
  title: "Edit customer",
  status: "validated",
  revision: 2,
  validated_revision: 2,
  expires_at: "2026-11-07T00:00:00Z",
  values: {amount: "12.30"},
  field_errors: {},
  changes: [
    {field: "amount", label: "Amount (CNY)", before: "10.00", after: "12.30"},
  ],
  form: {
    version: 1,
    schema: {
      type: "object",
      properties: {amount: {type: "string", title: "Amount (CNY)"}},
    },
  },
};

test("preview uses stored host before/after values and actions start disabled until durable state loads", () => {
  const html = renderToStaticMarkup(createElement(EditDraft, {result}));
  assert.match(html, /Change preview/);
  assert.match(html, /10.00/);
  assert.match(html, /12.30/);
  assert.match(html, /Amount \(CNY\)/);
  assert.match(html, /disabled="">Confirm changes/);
  assert.match(
    html,
    /Saving or validating this draft does not change the record/,
  );
});

test("server field errors are linked to the editable controls", () => {
  const html = renderToStaticMarkup(
    createElement(StructuredForm, {
      fields: [
        {type: "string", title: "Amount", path: ["amount"], value: "-1"},
      ],
      value: {amount: "-1"},
      errors: {amount: ["Enter a non-negative amount."]},
      onChange() {},
    }),
  );
  assert.match(html, /aria-invalid="true"/);
  assert.match(html, /aria-describedby=/);
  assert.match(html, /role="alert"/);
  assert.match(html, /Enter a non-negative amount/);
});

const panel = (overrides = {}) =>
  renderToStaticMarkup(
    createElement(DraftPanel, {
      draft: result,
      values: result.values,
      loaded: true,
      busy: false,
      onAction() {},
      onChange() {},
      onEdit() {},
      ...overrides,
    }),
  );

test("review and committed states preserve authoritative diff without editable controls", () => {
  const review = panel();
  assert.match(review, /Ready to confirm/);
  assert.match(review, /Continue editing/);
  assert.match(review, />Confirm changes/);
  assert.doesNotMatch(review, /<input|<select|>Validate and preview/);
  const committed = panel({draft: {...result, status: "committed"}});
  assert.match(committed, /Submitted changes/);
  assert.match(committed, /10.00/);
  assert.match(committed, /12.30/);
  assert.doesNotMatch(
    committed,
    /<input|<select|>Confirm changes|Draft expires|Proposed fields/,
  );
});

test("editing after review or changing a value removes the confirm action", () => {
  for (const overrides of [{editing: true}, {values: {amount: "13.00"}}]) {
    const html = panel(overrides);
    assert.match(html, /<input/);
    assert.match(html, />Validate and preview/);
    assert.doesNotMatch(html, />Confirm changes/);
  }
});

test("unsupported proposed choices stay visible and approval explains why it is blocked", () => {
  const schema = {
    version: 1,
    schema: {
      type: "object",
      properties: {
        job: {type: "string", title: "Job", enum: ["Developer", "PM"]},
      },
    },
  };
  const fields = [
    {
      type: "string",
      title: "Job",
      enum: ["Developer", "PM"],
      path: ["job"],
      value: "QA",
    },
  ];
  const html = renderToStaticMarkup(
    createElement(StructuredForm, {fields, value: {job: "QA"}, onChange() {}}),
  );
  assert.match(html, /QA · unsupported option/);
  assert.match(html, /role="combobox"[^>]*aria-invalid="true"/);
  const approval = renderToStaticMarkup(
    createElement(ApprovalCard, {
      toolName: "host_create",
      args: {job: "QA"},
      approval: {id: "grant", form: schema},
      respondToApproval() {},
    }),
  );
  assert.match(approval, /Some proposed values are invalid/);
  assert.match(approval, /disabled="">Approve/);
});
