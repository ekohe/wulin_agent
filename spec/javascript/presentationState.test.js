import {test} from "node:test";
import assert from "node:assert/strict";
import {presentationState} from "../../packages/response-ui/src/presentationState.js";
import {isTurnInProgress} from "../../app/javascript/wulin_agent/turnFeedback.js";

const layout = {id: "layout"};
test("OpenUI holds source and completed layout delivery until the turn settles", () => {
  for (const composition of [null, layout]) {
    const state = presentationState({enabled: true, pending: true, composition});
    assert.equal(state.phase, "composing");
    assert.equal(state.showUncomposed, false);
    assert.equal(state.composition, null);
  }
  const settled = presentationState({enabled: true, pending: false, composition: layout});
  assert.equal(settled.phase, "composed");
  assert.equal(settled.composition, layout);
});
test("missing, failed and disabled composition restore original sources after settlement", () => {
  for (const options of [{}, {composition: layout, failed: true}]) {
    const state = presentationState({enabled: true, pending: false, ...options});
    assert.equal(state.phase, "fallback");
    assert.equal(state.showUncomposed, true);
    assert.equal(state.composition, null);
  }
  assert.deepEqual(presentationState({enabled: false, pending: true, composition: layout}),
    {phase: "direct", composition: null, showUncomposed: true});
});
test("new turns and retries never defer completed historical answers", () => {
  const old = {role: "assistant", status: {type: "complete"}};
  const current = {role: "assistant", status: {type: "running"}};
  const messages = [{role: "user"}, old, {role: "user"}, current];
  assert.equal(isTurnInProgress(messages, old, {isRunning: true}, true), false);
  assert.equal(isTurnInProgress(messages, current, {isRunning: true}), true);
  assert.equal(isTurnInProgress(messages, current, {isRunning: false}), true);
});
test("cancellation, failure and approval pauses release current-turn fallback; resume defers it again", () => {
  for (const type of ["incomplete", "complete", "requires-action"]) {
    const message = {role: "assistant", status: {type}};
    const messages = [{role: "user"}, message];
    assert.equal(isTurnInProgress(messages, message, {isRunning: false}), false);
    assert.equal(isTurnInProgress(messages, message, {isRunning: true}), true);
    assert.equal(isTurnInProgress(messages, message, {isRunning: false}, true), type === "complete");
  }
});
