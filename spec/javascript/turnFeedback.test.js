import {test} from "node:test";
import assert from "node:assert/strict";
import {toolLabel} from "../../app/javascript/wulin_agent/toolOutcome";
import {analysisSummary} from "../../app/javascript/wulin_agent/analysisSummary";
import {isAnalysisResult} from "../../app/javascript/wulin_agent/analysisResult";
import {isFirstAssistantInTurn, isLastAssistantInTurn, turnText, shouldShowTurnActions, shouldShowTurnFeedback, currentStep} from "../../app/javascript/wulin_agent/turnFeedback";

const user = (text) => ({role: "user", content: [{type: "text", text}]});
const assistant = (...parts) => ({role: "assistant", content: parts});
const text = (value) => ({type: "text", text: value});
const call = {type: "tool-call", toolCallId: "call_1"};

const messages = [
  user("Delete Alice"),
  assistant(text("I'll delete Alice."), call),
  assistant(text("Done."), text("Anything else?")),
  user("No"),
  assistant(call),
];

test("knows where a turn starts and ends", () => {
  assert.equal(isFirstAssistantInTurn(messages, 1), true);
  assert.equal(isFirstAssistantInTurn(messages, 2), false);
  assert.equal(isLastAssistantInTurn(messages, 1), false);
  assert.equal(isLastAssistantInTurn(messages, 2), true);
});

test("copies every text segment of the turn, a blank line apart", () => {
  assert.equal(turnText(messages, 2), "I'll delete Alice.\n\nDone.\n\nAnything else?");
});

test("has nothing to copy for a turn without text", () => {
  assert.equal(turnText(messages, 4), "");
});

test("completed turn actions and feedback remain available while a subsequent turn runs or waits for approval", () => {
  const old = {...assistant(text("Completed reply")), status: {type: "complete"}, metadata: {custom: {messageId: 1}}};
  const next = {...assistant(text("In progress")), status: {type: "running"}};
  for (const pending of [[], [next], [{...next, status: {type: "requires-action"}}]]) {
    const history = [user("First"), old, user("Next"), ...pending];
    assert.equal(shouldShowTurnActions(history, old, {isRunning: true}), true);
    assert.equal(shouldShowTurnFeedback(history, old, {isRunning: true}), true);
    if (pending.length) assert.equal(shouldShowTurnActions(history, pending[0], {isRunning: true}), false);
  }
});

test("only a settled turn's final assistant message owns actions, including queued and interrupted turns", () => {
  const earlier = assistant(text("Preparing"));
  const last = {...assistant(text("Done")), status: {type: "complete"}};
  const history = [user("First"), earlier, last];
  assert.equal(shouldShowTurnActions(history, earlier, {isRunning: false}), false);
  assert.equal(shouldShowTurnActions(history, last, {isRunning: true}), false);
  assert.equal(shouldShowTurnActions(history, last, {isRunning: false}), true);
  assert.equal(shouldShowTurnActions(history, last, {isRunning: true, capabilities: {queue: true}}), true);
  assert.equal(shouldShowTurnFeedback(history, last, {isRunning: false}), false);
  for (const type of ["running", "requires-action"]) {
    const pending = {...last, status: {type}};
    assert.equal(shouldShowTurnActions([user("First"), pending], pending, {isRunning: false}), false);
  }
  const interrupted = {...last, status: {type: "incomplete", reason: "cancelled"}};
  assert.equal(shouldShowTurnActions([user("First"), interrupted], interrupted, {isRunning: false}), true);
});

test("legacy replies without explicit status remain copyable and non-assistant messages have no actions", () => {
  const legacy = assistant(text("Historical reply"));
  const history = [user("First"), legacy];
  assert.equal(shouldShowTurnActions(history, legacy, {isRunning: false}), true);
  assert.equal(shouldShowTurnActions(history, history[0], {isRunning: false}), false);
  assert.equal(shouldShowTurnActions(history, assistant(text("Unknown")), {isRunning: false}), false);
});

test("approval resume, cancellation and retry only change the active turn's actions", () => {
  const completed = {...assistant(text("Earlier completed reply")), status: {type: "complete"}};
  const start = [user("Earlier"), completed, user("Approval task")];
  const paused = {...assistant(call), status: {type: "requires-action"}};
  const resumed = {...assistant(call), status: {type: "complete"}};
  const streaming = {...assistant(text("Resuming")), status: {type: "running"}};
  const cancelled = {...streaming, status: {type: "incomplete", reason: "cancelled"}};
  const done = {...streaming, status: {type: "complete"}};
  for (const [suffix, running, expected] of [
    [[paused], false, false],
    [[resumed, streaming], true, false],
    [[resumed, cancelled], false, true],
    [[resumed, streaming], true, false],
    [[resumed, done], false, true],
  ]) {
    const history = [...start, ...suffix];
    assert.equal(shouldShowTurnActions(history, completed, {isRunning: running}), true);
    assert.equal(shouldShowTurnActions(history, suffix.at(-1), {isRunning: running}), expected);
    if (suffix.length > 1) assert.equal(shouldShowTurnActions(history, suffix[0], {isRunning: running}), false);
  }
});

test("the working line names the tool the running turn reached last", () => {
  const call = (toolName) => ({type: "tool-call", toolCallId: toolName, toolName});
  assert.equal(currentStep([]), null);
  assert.equal(currentStep([{role: "user", content: [{type: "text", text: "Hi"}]}]), null);
  assert.equal(currentStep([{role: "assistant", content: [{type: "text", text: "Looking"}]}]), null);
  assert.equal(currentStep([{role: "assistant", content: [call("list_records"), {type: "text", text: "…"}, call("analyze_grid")]}]), "analyze_grid");
});

test("tool identifiers read as labels", () => {
  assert.equal(toolLabel("analyze_grid"), "Analyze grid");
  assert.equal(toolLabel("present_openui"), "Present openui");
  assert.equal(toolLabel("list-records"), "List records");
  assert.equal(toolLabel(undefined), "");
});

test("a lowest-first ranking is summarized from the bottom", () => {
  const ranking = (order, rows) => ({display: "analysis", version: 1, title: "Revenue",
    dataset: {dimension: {type: "nominal"}, measure: {additive: true, partitioned: true}, rows, group_count: 3, total: 20,
      selected_total: rows.reduce((sum, row) => sum + row.value, 0), selection: {returned: rows.length, limited: true},
      scope: {source: "s", coverage: "complete", description: "All rows"}},
    presentation: {type: "bar", task: "ranking", ...(order ? {order} : {})}});
  const lowest = ranking("lowest", [{id: "c", label: "Atlas", value: 5}, {id: "b", label: "Galaxy", value: 7}]);
  assert.equal(isAnalysisResult(lowest), true);
  assert.deepEqual(analysisSummary(lowest), ["Atlas is lowest with 5.", "Bottom 2: 12 · 60% of the total."]);
  const highest = ranking(null, [{id: "a", label: "Cedar", value: 8}, {id: "b", label: "Galaxy", value: 7}]);
  assert.match(analysisSummary(highest)[0], /^Cedar leads with 8/);
  assert.match(analysisSummary(highest)[1], /^Top 2:/);
  assert.equal(isAnalysisResult({...lowest, presentation: {...lowest.presentation, order: "sideways"}}), false);
});
