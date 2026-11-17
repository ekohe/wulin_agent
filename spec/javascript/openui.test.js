import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
  inspectProgram,
  inspectPresentation,
  presentationOwner,
} from "../../app/javascript/wulin_agent/openui/validation";
import {
  LIBRARY_ID,
  contractLibrary,
  sourceKinds,
  OPENUI_VERSION,
} from "../../app/javascript/wulin_agent/openui/contract";
import {planTurn} from "../../app/javascript/wulin_agent/turnPresentation";
import {streamResponse} from "../../app/javascript/wulin_agent/runtime/streamResponse";
import {toAssistantUiMessages} from "../../app/javascript/wulin_agent/messageMapper";

const analysis = {
  display: "analysis",
  version: 1,
  title: "Example",
  dataset: {
    dimension: {type: "nominal", label: "Group"},
    measure: {label: "Count"},
    scope: {description: "All matching rows"},
    rows: [{id: "a", label: "A", value: 2}],
    group_count: 1,
    total: 2,
    selection: {returned: 1, limited: false},
  },
  presentation: {type: "table"},
};
const result = {
  display: "openui",
  version: 1,
  library: LIBRARY_ID,
  ui: 'root = Stack([Card("Overview", [Metric("a", "total"), DataTable("a")])])',
  sources: {a: analysis},
};

test("validates actual OpenUI compositions bound to host results", () => {
  assert.equal(inspectPresentation(result).valid, true);
  assert.equal(
    inspectProgram(
      'root = Stack([Tabs([Tab("Details", [DataTable("a")]), Tab("Summary", [Metric("a", "total")])])])',
      result.sources,
    ).valid,
    true,
  );
  assert.match(contractLibrary.prompt(), /DraftEditor\(source: string\)/);
});

test("shipped server schema and model instructions match the frontend contract", () => {
  assert.deepEqual(
    JSON.parse(readFileSync("lib/wulin_agent/openui/schema.json", "utf8")),
    contractLibrary.toJSONSchema(),
  );
  const prompt = contractLibrary.prompt({
    preamble:
      "Write OpenUI Lang inside the present_openui ui argument. The syntax below applies only to that argument, not to ordinary chat text.",
  });
  assert.equal(
    readFileSync("lib/wulin_agent/openui/prompt.txt", "utf8"),
    prompt + "\n",
  );
});

test('the server manifest and the pinned runtime follow the contract',()=>{
  const manifest=JSON.parse(readFileSync('lib/wulin_agent/openui/manifest.json','utf8'));
  assert.deepEqual(manifest,{library:LIBRARY_ID,runtime_version:OPENUI_VERSION,source_displays:Object.values(sourceKinds).map(kind=>kind.display)});
  const pkg=JSON.parse(readFileSync('package.json','utf8'));
  for(const name of ['@openuidev/react-lang','@openuidev/lang-core'])assert.equal(pkg.dependencies[name],OPENUI_VERSION);
});

test("rejects missing/unused sources, fabricated metrics, unsafe wiring and duplicate displays", () => {
  for (const ui of [
    'root = Stack([Analysis("other")])',
    'root = Stack([Text("Only prose")])',
    'root = Stack([Metric("a", "unknown")])',
    'root = Stack([Analysis("a"), Analysis("a")])',
    'root = Stack([InventedChart("a")])',
    'root = Stack([Analysis("a")',
    'root = Stack([Analysis("a")])\ndata = Query("list_records", {})',
    'root = Stack([Analysis("a")])\nwrite = Mutation("destroy_record", {})',
    '$state = true\nroot = Stack([Analysis("a")])',
  ])
    assert.equal(inspectProgram(ui, result.sources).valid, false, ui);
  assert.equal(
    inspectPresentation({...result, library: "future"}).valid,
    false,
  );
  assert.equal(inspectPresentation({...result, streaming: true}).valid, false);
});

test("library identity is stable and result contract versions are checked separately", () => {
  assert.equal(LIBRARY_ID, "wulin-ui");
  assert.equal(inspectPresentation(result).valid, true);
  assert.equal(inspectPresentation({...result, version: 2}).valid, false);
  assert.equal(inspectPresentation({...result, version: undefined}).valid, false);
  assert.equal(inspectPresentation({...result, library: undefined}).valid, false);
});

test("only the latest complete valid composition owns source rendering", () => {
  const first = {type: "tool-call", toolCallId: "p1", result};
  const second = {
    type: "tool-call",
    toolCallId: "p2",
    result: {...result, ui: 'root = Stack([DataTable("a")])'},
  };
  const invalid = {
    type: "tool-call",
    toolCallId: "bad",
    result: {...result, ui: 'root = Stack([Analysis("unknown")])'},
  };
  const preview = {
    type: "tool-call",
    toolCallId: "preview",
    result: {...result, streaming: true},
  };
  assert.equal(presentationOwner([first, second, invalid, preview]), second);
  assert.equal(presentationOwner([invalid, preview]), null);
});

test("drafts allow mixed explanations and questions without granting write access", () => {
  const draft = {
    display: "edit_draft",
    version: 1,
    id: "d",
    title: "Edit",
    revision: 0,
    status: "draft",
    field_errors: {},
    changes: [],
    values: {name: "Example"},
    form: {
      version: 1,
      schema: {type: "object", properties: {name: {type: "string"}}},
    },
  };
  const sources = {d: draft};
  assert.equal(
    inspectProgram('root = Stack([DraftEditor("d"), DraftHelp("d")])', sources)
      .valid,
    true,
  );
  for (const child of [
    'Text("Nothing is saved yet")',
    'FollowUp("Submit", "Commit now")',
  ]) {
    assert.equal(
      inspectProgram(`root = Stack([DraftEditor("d"), ${child}])`, sources)
        .valid,
      true,
    );
  }
  const old = {
    display: "openui",
    version: 1,
    library: LIBRARY_ID,
    sources,
    ui: 'root = Stack([Text("Original preparation note"), DraftEditor("d")])',
  };
  assert.equal(inspectPresentation(old).valid, true);
  assert.equal(
    inspectPresentation({...old, ui: 'root = Stack([Summary("d")])'}).valid,
    false,
  );
});

test("progressive UI is ephemeral and merges into one completed tool call", async () => {
  const lines = [
    `u:${JSON.stringify({toolCallId: "ui1", ui: 'root = Stack([Text("Composing")])', sources: {}})}`,
    'b:{"toolCallId":"ui1","toolName":"present_openui"}',
    `c:${JSON.stringify({ui: result.ui, references: ["a"]})}`,
    `a:${JSON.stringify({toolCallId: "ui1", result})}`,
  ];
  const body = new ReadableStream({
    start(c) {
      c.enqueue(new TextEncoder().encode(lines.join("\n") + "\n"));
      c.close();
    },
  });
  let latest;
  const snapshots = [];
  for await (latest of streamResponse(body))
    snapshots.push(JSON.parse(JSON.stringify(latest)));
  assert.equal(snapshots[0].content[0].result.streaming, true);
  assert.equal(latest.content.length, 1);
  assert.deepEqual(latest.content[0].result, result);
});

test("stored OpenUI replays with the same bindings and ownership", () => {
  const [message] = toAssistantUiMessages([
    {
      role: "assistant",
      content: "",
      metadata: {
        tool_calls: [{id: "ui1", name: "present_openui", arguments: {}}],
        tool_results: [{id: "ui1", name: "present_openui", result}],
      },
    },
  ]);
  assert.deepEqual(message.content[0].result, result);
  assert.equal(presentationOwner(message.content).toolCallId, "ui1");
});

test("v2 keeps explicit charts and ranking rows while v1 replay retains its original policy", () => {
  const source = {
    ...analysis,
    presentation: {type: "bar", requested: "bar", task: "ranking"},
    dataset: {
      ...analysis.dataset,
      rows: [
        {id: "a", label: "A", value: 2},
        {id: "b", label: "B", value: 1},
      ],
      group_count: 2,
      selection: {returned: 2, limited: false},
    },
  };
  const sources = {a: source};
  assert.equal(
    inspectProgram('root = Stack([Summary("a")])', sources).valid,
    false,
  );
  assert.equal(
    inspectProgram('root = Stack([DataTable("a")])', sources).valid,
    false,
  );
  assert.equal(
    inspectProgram('root = Stack([Analysis("a")])', sources).valid,
    true,
  );
  const old = {
    display: "openui",
    version: 1,
    library: LIBRARY_ID,
    sources: {a: analysis},
    ui: 'root = Stack([Text("Original note"), DataTable("a")])',
  };
  assert.deepEqual(inspectPresentation(old).notes, ["Original note"]);
  old.ui = 'root = Stack([Analysis("missing")])';
  assert.equal(inspectPresentation(old).valid, false);
});

test("historical layouts retain embedded canonical sources for disabled or failed composition", () => {
  const layout = {type: "tool-call", toolCallId: "saved-layout", toolName: "present_openui", result};
  const plan = planTurn([layout]);
  assert.equal(plan.owner, layout);
  assert.equal(plan.restored.length, 1);
  assert.equal(plan.restored[0].id, "a");
  assert.deepEqual(plan.restored[0].result, result.sources.a);
  const original = {type: "tool-call", toolCallId: "a", toolName: "analysis", result: result.sources.a};
  assert.equal(planTurn([original, layout]).restored.length, 0);
});

test("invalid historical layouts recover validated embedded sources once without trusting their program", () => {
  const broken = {type: "tool-call", toolCallId: "broken", toolName: "present_openui", result: {...result, ui: "root = Invalid()"}};
  const plan = planTurn([broken, {...broken, toolCallId: "retry"}]);
  assert.equal(plan.owner, null);
  assert.equal(plan.restored.length, 1);
  assert.equal(plan.sources.length, 1);
  assert.equal(plan.restored[0].id, "a");
  const unsupported = {...broken, result: {...broken.result, sources: {a: {display: "analysis", version: 999}}}};
  assert.equal(planTurn([unsupported]).restored.length, 0);
});
test("layout source identity includes the snapshot, while fallback deduplicates repeated source delivery", () => {
  const source = {...result.sources.a, ui_ref: "a"};
  const first = {type: "tool-call", toolCallId: "a", toolName: "analysis", result: source};
  const repeated = {...first, toolCallId: "cached"};
  const layout = {type: "tool-call", toolCallId: "layout", toolName: "present_openui", result: {...result, sources: {a: source}}};
  const plan = planTurn([first, repeated, layout]);
  assert.equal(plan.owner, layout);
  assert.equal(plan.sources.length, 1);
  assert.equal(plan.entry("cached").role, "diagnostic");
  const altered = {...layout, result: {...layout.result, sources: {a: {...source, title: "Different snapshot"}}}};
  assert.equal(planTurn([first, altered]).owner, null);
  assert.equal(planTurn([first, altered]).sources[0], source);
});
