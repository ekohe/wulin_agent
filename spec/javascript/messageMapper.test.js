import {test} from "node:test";
import assert from "node:assert/strict";
import {
  hasPendingApprovalInApi,
  hasSavedResponse,
  toAssistantUiMessages,
} from "../../app/javascript/wulin_agent/messageMapper";

const shape = (content) =>
  content.map((part) =>
    part.type === "text" ? `text:${part.text}` : `call:${part.toolCallId}`,
  );

test("restores the server form descriptor after a conversation reload", () => {
  const form = {
    version: 1,
    schema: {type: "object", properties: {enabled: {type: "boolean"}}},
  };
  const [message] = toAssistantUiMessages([
    {
      role: "assistant",
      content: "",
      metadata: {
        tool_calls: [
          {id: "call_form", name: "enable", arguments: {enabled: false}},
        ],
        tool_results: [
          {
            id: "call_form",
            name: "enable",
            result: {status: "approval_required", approval_token: "tok", form},
          },
        ],
      },
    },
  ]);
  assert.deepEqual(message.content[0].approval.form, form);
  assert.equal(message.content[0].args.enabled, false);
});

const calls = [
  {id: "call_1", name: "list_grids", arguments: {}},
  {id: "call_2", name: "list_records", arguments: {controller: "people"}},
];
const results = [
  {id: "call_1", name: "list_grids", result: [{controller: "people"}]},
  {id: "call_2", name: "list_records", result: {total: 2}},
];

test("renders a stored turn in the order it happened", () => {
  const [, assistant] = toAssistantUiMessages([
    {role: "user", content: "How many people?"},
    {
      role: "assistant",
      content: "Let me check.\n\nThere are 2 people.",
      metadata: {
        tool_calls: calls,
        tool_results: results,
        parts: [
          {type: "text", text: "Let me check."},
          {type: "tool_call", id: "call_1"},
          {type: "tool_call", id: "call_2"},
          {type: "text", text: "There are 2 people."},
        ],
      },
    },
  ]);

  assert.deepEqual(shape(assistant.content), [
    "text:Let me check.",
    "call:call_1",
    "call:call_2",
    "text:There are 2 people.",
  ]);
  assert.deepEqual(assistant.content[2].result, {total: 2});
});

test("renders a turn stored before the order was kept as calls, then text", () => {
  const [assistant] = toAssistantUiMessages([
    {
      role: "assistant",
      content: "There are 2 people.",
      metadata: {tool_calls: calls, tool_results: results},
    },
  ]);

  assert.deepEqual(shape(assistant.content), [
    "call:call_1",
    "call:call_2",
    "text:There are 2 people.",
  ]);
});

test("keeps calls and text the stored order does not mention", () => {
  const [assistant] = toAssistantUiMessages([
    {
      role: "assistant",
      content: "There are 2 people.",
      metadata: {
        tool_calls: calls,
        tool_results: results,
        parts: [{type: "tool_call", id: "call_2"}],
      },
    },
  ]);

  assert.deepEqual(shape(assistant.content), [
    "call:call_2",
    "call:call_1",
    "text:There are 2 people.",
  ]);
});

test("marks a paused turn as requiring action, with the approval's expiry", () => {
  const apiMessages = [
    {role: "user", content: "Delete Alice"},
    {
      role: "assistant",
      content: "",
      metadata: {
        tool_calls: [
          {id: "call_1", name: "destroy_record", arguments: {id: 1}},
        ],
        tool_results: [
          {
            id: "call_1",
            name: "destroy_record",
            result: {
              status: "approval_required",
              approval_token: "tok",
              approval_expires_at: "2026-11-03T04:00:00Z",
            },
          },
        ],
        parts: [{type: "tool_call", id: "call_1"}],
      },
    },
  ];
  const [, assistant] = toAssistantUiMessages(apiMessages);

  assert.deepEqual(assistant.status, {
    type: "requires-action",
    reason: "tool-calls",
  });
  assert.deepEqual(assistant.content[0].approval, {
    id: "tok",
    expiresAt: "2026-11-03T04:00:00Z",
  });
  assert.equal(hasPendingApprovalInApi(apiMessages), true);
});

test("shows an expired call's stored result rather than inferring an approval", () => {
  const [assistant] = toAssistantUiMessages([
    {
      role: "assistant",
      content: "",
      metadata: {
        tool_calls: [{id: "call_1", name: "destroy_record", arguments: {}}],
        tool_results: [
          {
            id: "call_1",
            name: "destroy_record",
            result: {status: "expired", tool: "destroy_record"},
          },
        ],
      },
    },
  ]);

  assert.equal(assistant.content[0].approval, undefined);
  assert.deepEqual(assistant.content[0].result, {
    status: "expired",
    tool: "destroy_record",
  });
  assert.equal(assistant.status, undefined);
});

test("marks an attachment the assistant can no longer read as unavailable", () => {
  const [message] = toAssistantUiMessages([
    {role: "user", content: "see", metadata: {archive_id: "a1", archive_filename: "f.md", archive_unavailable: true}},
  ]);

  assert.equal(message.metadata.custom.archive.unavailable, true);
});

test("approval replay never borrows another call's result or infers rejection from later prose", () => {
  const paused = {
    role: "assistant",
    content: "",
    metadata: {
      tool_calls: [{id: "a", name: "create", arguments: {name: "A"}}],
      tool_results: [
        {
          id: "a",
          name: "create",
          result: {status: "approval_required", approval_token: "grant-a"},
        },
      ],
    },
  };
  const unrelated = {
    role: "assistant",
    content: "Created B",
    metadata: {
      tool_calls: [{id: "b", name: "create"}],
      tool_results: [{id: "b", name: "create", result: {id: "B"}}],
    },
  };
  const messages = [paused, {role: "user", content: "Create B"}, unrelated];
  assert.equal(
    toAssistantUiMessages(messages)[0].content[0].approval.approved,
    undefined,
  );
  assert.equal(hasPendingApprovalInApi(messages), true);
  for (const status of ["success", "error", "rejected", "expired"]) {
    const resolved = {
      role: "assistant",
      content: "",
      metadata: {tool_results: [{id: "a", name: "create", result: {status}}]},
    };
    const part = toAssistantUiMessages([...messages, resolved])[0].content[0];
    assert.equal(
      part.approval.approved,
      !["rejected", "expired"].includes(status),
    );
    assert.equal(part.result.status, status);
    assert.equal(hasPendingApprovalInApi([...messages, resolved]), false);
  }
});

test("approval replay shows the arguments actually confirmed for that exact call", () => {
  const messages = [
    {
      role: "assistant",
      content: "",
      metadata: {
        tool_calls: [{id: "edit", name: "create", arguments: {job: "QA"}}],
        tool_results: [
          {
            id: "edit",
            name: "create",
            result: {status: "approval_required", approval_token: "grant"},
          },
        ],
      },
    },
    {
      role: "assistant",
      content: "Done",
      metadata: {
        tool_results: [
          {
            id: "edit",
            name: "create",
            result: {success: true},
            executed_arguments: {job: "Developer"},
          },
        ],
      },
    },
  ];
  const part = toAssistantUiMessages(messages)[0].content[0];
  assert.deepEqual(part.args, {job: "Developer"});
  assert.equal(part.approval.approved, true);
});

test("history snapshots retain stable identities and completed local streams do not need resetting", () => {
  const saved = [{id: 50, role: "user", content: "Read"}, {id: 51, role: "assistant", content: "Done"}];
  assert.deepEqual(toAssistantUiMessages(saved).map(message => message.id), ["50", "51"]);
  assert.deepEqual(toAssistantUiMessages(saved).map(message => message.id), toAssistantUiMessages(saved).map(message => message.id));
  const complete = {role: "assistant", content: [{type: "text", text: "Done"}], status: {type: "complete"}, metadata: {custom: {messageId: 51}}};
  assert.equal(hasSavedResponse([complete], saved), true);
  assert.equal(hasSavedResponse([{...complete, metadata: {custom: {messageId: "51"}}}], saved), true);
  for (const type of ["running", "requires-action", "incomplete"]) {
    assert.equal(hasSavedResponse([{...complete, status: {type}}], saved), false);
  }
  assert.equal(hasSavedResponse([complete], [...saved, {id: 52, role: "assistant"}]), false);
  assert.equal(hasSavedResponse([complete], [...saved, {id: 52, role: "user"}]), false);
  assert.equal(hasSavedResponse([{...complete, metadata: {}}], saved), false);
  assert.equal(hasSavedResponse([], saved), false);
});

test("the same saved identity cannot conceal changed content, results or approval state", () => {
  const saved = [{id: 71, role: "assistant", content: "Done", metadata: {
    tool_calls: [{id: "query", name: "lookup", arguments: {b: 2, a: 1}}],
    tool_results: [{id: "query", name: "lookup", result: {value: "90071992547409.99"}}],
  }}];
  const current = {...toAssistantUiMessages(saved)[0], status: {type: "complete"}};
  current.content[0].args = {a: 1, b: 2};
  current.content[0].argsText = "irrelevant formatting";
  assert.equal(hasSavedResponse([current], saved), true);
  const text = structuredClone(saved); text[0].content = "Corrected";
  assert.equal(hasSavedResponse([current], text), false);
  const changed = structuredClone(saved); changed[0].metadata.tool_results[0].result.value = "90071992547409.98";
  assert.equal(hasSavedResponse([current], changed), false);
  const approval = structuredClone(saved); approval[0].metadata.tool_results[0].result = {status: "approval_required", approval_token: "review"};
  assert.equal(hasSavedResponse([current], approval), false);
});
