import {test} from "node:test";
import assert from "node:assert/strict";
import {resolveStatus} from "../../app/javascript/wulin_agent/conversationStatus";

test("a resumed local approval stream outranks a stale server approval status", () => {
  const local = {threadRunning: true, conversationId: 4, selectedId: "4"};
  assert.equal(resolveStatus("awaiting_approval", local), "running");
  assert.equal(resolveStatus("idle", local), "running");
  assert.equal(resolveStatus("idle", {...local, threadRunning: false}), "idle");
});

test("other conversations and genuine approval pauses retain server status", () => {
  assert.equal(resolveStatus("awaiting_approval", {threadRunning: false, conversationId: 4, selectedId: 4}), "awaiting_approval");
  assert.equal(resolveStatus("awaiting_approval", {threadRunning: true, conversationId: 5, selectedId: 4}), "awaiting_approval");
});
