import {streamResponse} from "../../app/javascript/wulin_agent/runtime/streamResponse";
import {test} from "node:test";
import assert from "node:assert/strict";
import {
  exportTurn,
  turnSources,
  turnParts,
} from "../../app/javascript/wulin_agent/turnPresentation";
import {analysisSummary} from "../../app/javascript/wulin_agent/analysisSummary";
import {
  formatNumber,
  formatScalar,
} from "../../app/javascript/wulin_agent/presentationFormat";
const analysis = {
  display: "analysis",
  version: 1,
  title: "Equipment demand",
  ui_ref: "a",
  dataset: {
    dimension: {label: "Item"},
    measure: {
      label: "Units",
      unit: "units",
      precision: 0,
      additive: true,
      partitioned: true,
    },
    scope: {description: "Approved requests · all dates", coverage: "complete"},
    rows: [
      {id: "1", label: "Camera", value: 950},
      {id: "2", label: "Microphone", value: 550},
    ],
    total: 1700,
    selected_total: 1500,
    group_count: 3,
    selection: {returned: 2, limited: true},
  },
  presentation: {task: "ranking", type: "table"},
};
const draft = {
  display: "edit_draft",
  version: 1,
  id: "equipment-draft",
  title: "Edit equipment",
  revision: 1,
  validated_revision: 1,
  status: "validated",
  field_errors: {},
  changes: [{field: "quantity", label: "Quantity", before: 3, after: 4}],
  values: {quantity: 4},
  form: {
    version: 1,
    schema: {
      type: "object",
      properties: {quantity: {type: "integer", title: "Quantity"}},
    },
  },
};
const call = (id, result) => ({
  type: "tool-call",
  toolCallId: id,
  toolName: "host_tool",
  result,
});
const assistant = (...content) => ({role: "assistant", content});

test("ranking conclusions derive facts and valid shares from the canonical snapshot", () => {
  const summary = analysisSummary(analysis).join(" ");
  assert.match(summary, /Camera leads with 950 units/);
  assert.match(summary, /1,500 units · 88.2%/);
  assert.doesNotMatch(
    analysisSummary({
      ...analysis,
      dataset: {
        ...analysis.dataset,
        measure: {...analysis.dataset.measure, partitioned: false},
      },
    }).join(" "),
    /%/,
  );
  const tied = {
    ...analysis,
    dataset: {
      ...analysis.dataset,
      rows: [
        {id: "1", label: "A", value: 3},
        {id: "2", label: "B", value: 3},
      ],
    },
  };
  assert.match(analysisSummary(tied)[0], /share the lead/);
});

test("exports one trusted result across approval continuations and OpenUI bindings", async () => {
  const ui = {
    display: "openui",
    version: 1,
    library: "wulin-ui",
    sources: {a: analysis},
    ui: 'root = Stack([Analysis("a")])',
  };
  const messages = [
    {role: "user", content: []},
    assistant(call("a", analysis)),
    assistant(call("ui", ui), {type: "text", text: "The chart is above."}),
  ];
  assert.equal(turnSources(turnParts(messages, 2)).length, 1);
  const text = await exportTurn(messages, 2);
  assert.equal((text.match(/Equipment demand/g) || []).length, 1);
  assert.match(text, /Camera\t950/);
  assert.doesNotMatch(text, /chart is above/);
  assert.equal(
    turnSources(
      turnParts(
        [
          ...messages,
          {role: "user", content: []},
          assistant({type: "text", text: "Next"}),
        ],
        4,
      ),
    ).length,
    0,
  );
});

test("draft export reloads current state and never copies stale preparation claims", async () => {
  const messages = [
    assistant(call("d", draft), {type: "text", text: "Nothing is saved yet."}),
  ];
  const text = await exportTurn(messages, 0, {
    loadDraft: async (id) => {
      assert.equal(id, "equipment-draft");
      return {...draft, status: "committed"};
    },
  });
  assert.match(text, /Current status: committed/);
  assert.match(text, /Quantity: 3 → 4/);
  assert.doesNotMatch(text, /Nothing is saved/);
  await assert.rejects(
    exportTurn(messages, 0, {
      loadDraft: async () => {
        throw new Error("permission revoked");
      },
    }),
    /permission revoked/,
  );
});

test("formatting honors explicit metadata and preserves exact decimal strings", () => {
  assert.equal(
    formatNumber(1234.5, {precision: 2, locale: "en-US"}),
    "1,234.50",
  );
  assert.equal(
    formatNumber(12, {currency: "USD", precision: 2, locale: "en-US"}),
    "$12.00",
  );
  assert.equal(
    formatScalar("9007199254740993.01", {format: "decimal"}),
    "9,007,199,254,740,993.01",
  );
});

test("operation receipts require an explicit success and retain distinct calls with equal record IDs", async () => {
  const receipt = {
    success: true,
    id: 1,
    receipt: {version: 1, operation: "create", resource: "Equipment", id: 1},
  };
  const messages = [
    assistant(
      call("create-a", receipt),
      call("create-b", {
        ...receipt,
        receipt: {...receipt.receipt, resource: "Locations"},
      }),
    ),
  ];
  assert.equal(turnSources(turnParts(messages, 0)).length, 2);
  const text = await exportTurn(messages, 0);
  assert.match(text, /Record created · Equipment · ID 1/);
  assert.match(text, /Record created · Locations · ID 1/);
  assert.equal(
    turnSources([call("failed", {...receipt, success: false})]).length,
    0,
  );
});

test("host validation failures cannot export a successful model claim", async () => {
  const messages = [
    assistant(call("failed", {success: false, errors: ["Invalid value"]}), {
      type: "text",
      text: "Created successfully",
    }),
  ];
  const text = await exportTurn(messages, 0);
  assert.match(text, /Invalid value/);
  assert.doesNotMatch(text, /Created successfully/);
});

test("streamed confirmation keeps the edited arguments on the original call", async () => {
  const lines = [
    'b:{"toolCallId":"edited","toolName":"create"}',
    'a:{"toolCallId":"edited","result":{"success":true},"executedArguments":{"job":"Developer"}}',
  ];
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(lines.join("\n") + "\n"));
      controller.close();
    },
  });
  let final;
  for await (const message of streamResponse(body)) final = message;
  assert.deepEqual(final.content[0].args, {job: "Developer"});
});

test("copying a completed answer stays scoped while a later reply streams", async () => {
  const first = [{role: "user", content: []}, assistant(call("report", analysis))];
  const original = await exportTurn(first, 1);
  const next = [...first, {role: "user", content: []}, assistant({type: "text", text: "A different response is streaming"})];
  assert.equal(await exportTurn(next, 1), original);
  next[3] = assistant(call("draft", draft), {type: "text", text: "New response with a separate draft"});
  assert.equal(await exportTurn(next, 1, {loadDraft: () => { throw new Error("Must not read the later turn's draft"); }}), original);
});

test("invalid copy positions cannot select neighboring replies", async () => {
  const history = [{role: "user", content: []}, assistant({type: "text", text: "Only this reply"})];
  for (const index of [-1, 0, 3]) {
    assert.deepEqual(turnParts(history, index), []);
    await assert.rejects(exportTurn(history, index));
  }
});

test("draft copy rejects another draft and an older revision", async () => {
  const history = [assistant(call("d", draft))];
  for (const snapshot of [{...draft, id: "different-draft"}, {...draft, revision: 0, validated_revision: 0}]) {
    await assert.rejects(exportTurn(history, 0, {loadDraft: async () => snapshot}), /not supported/);
  }
});

test("approval continuations remain in one copy scope during a later retry", async () => {
  const history = [
    {role: "user", content: []},
    assistant({type: "text", text: "Approval request"}),
    assistant(call("d", draft), {type: "text", text: "Prepared"}),
  ];
  let release;
  const pending = exportTurn(history, 2, {loadDraft: () => new Promise(resolve => {release = resolve;})});
  history.push({role: "user", content: []}, assistant({type: "text", text: "Later cancelled reply"}));
  history[4] = assistant({type: "text", text: "Later retry in progress"});
  release({...draft, status: "committed", revision: 2});
  const copied = await pending;
  assert.match(copied, /Current status: committed/);
  assert.doesNotMatch(copied, /Approval request|Prepared|Later retry|Later cancelled/);
});
