import {test} from "node:test";
import assert from "node:assert/strict";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {RecordResult} from "../../packages/response-ui/src/index.js";

test("malformed historical record fields cannot crash outcome selection", async () => {
  const {isRecordOutcome} = await import("../../packages/response-ui/src/core.js");
  const result = {success: true, receipt: {version: 1, operation: "create", resource: "Item", id: 14}, record: {version: 1, state: "saved", fields: []}};
  for (const fields of [[null], [{name: "name", label: "Name", value: "A"}, {name: "name", label: "Name", value: "B"}], [{name: "", label: "Empty", value: 0}]])
    assert.equal(isRecordOutcome({...result, record: {...result.record, fields}}), false);
});

test("record labels preserve exact monetary strings and reject rounded receipt IDs", async () => {
  const {isRecordOutcome} = await import("../../packages/response-ui/src/core.js");
  const result = {success: true, receipt: {version: 1, operation: "create", resource: "Item", id: "9007199254740993"}, record: {version: 1, state: "saved", fields: [
    {name: "amount", label: "Amount", value: "90071992547409.93"},
  ]}};
  assert.equal(isRecordOutcome(result), true);
  const html = renderToStaticMarkup(createElement(RecordResult, {result}));
  assert.match(html, /<td>9007199254740993<\/td><td>90071992547409\.93<\/td>/);
  assert.equal(isRecordOutcome({...result, receipt: {...result.receipt, id: Number.MAX_SAFE_INTEGER + 1}}), false);
  for (const value of [Number.MAX_SAFE_INTEGER + 1, {cents: Number.MAX_SAFE_INTEGER + 1}, [Infinity]])
    assert.equal(isRecordOutcome({...result, record: {...result.record, fields: [{name: "amount", label: "Amount", value}]}}), false);
});
