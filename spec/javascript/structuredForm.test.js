import {test} from "node:test";
import assert from "node:assert/strict";
import {formFields, setFormValue, parseFieldValue, parseChoiceValue, fieldError} from "../../app/javascript/wulin_agent/structuredForm";
import {parseApprovalDraft} from "../../app/javascript/wulin_agent/approvalDrafts";
import {strings} from "../../app/javascript/wulin_agent/strings";

const form = {version: 1, schema: {type: "object", properties: {
  id: {type: "integer", readOnly: true},
  attributes: {type: "object", properties: {
    age: {type: "integer"}, vip: {type: "boolean"}, job: {type: "string", enum: ["Developer", "PM"]},
  }},
}, required: ["id", "attributes"]}};

test("preserves numeric, boolean and enum types while editing a nested draft", () => {
  const original = {id: "uuid-id", attributes: {age: 25, vip: false, job: "PM"}};
  const fields = formFields(form, original);
  assert.equal(fields.length, 4);
  assert.equal(fieldError(fields[0], strings), ""); // UUID identity is read-only.
  const age = fields.find((field) => field.path.at(-1) === "age");
  const next = setFormValue(original, age.path, parseFieldValue(age, "30"));
  assert.deepEqual(next, {id: "uuid-id", attributes: {age: 30, vip: false, job: "PM"}});
  assert.equal(original.attributes.age, 25);
  assert.equal(fieldError({...age, value: 2.5}, strings), strings.formNumber);
  assert.equal(fieldError({...age, value: Infinity}, strings), strings.formNumber);
});

test("clearing an optional numeric value omits it without hiding its control", () => {
  const values = {id: 1, attributes: {age: 25}};
  const age = formFields(form, values).find((field) => field.path.at(-1) === "age");
  const next = setFormValue(values, age.path, parseFieldValue(age, ""));
  assert.equal(Object.hasOwn(next.attributes, "age"), false);
  assert.ok(formFields(form, next).some((field) => field.path.at(-1) === "age"));
});

test("falls back to JSON for unknown versions, fields and unsupported shapes", () => {
  assert.equal(formFields({...form, version: 2}, {id: 1, attributes: {}}), null);
  assert.equal(formFields(form, {id: 1, attributes: {association: {id: 2}}}), null);
  assert.equal(formFields({version: 1, schema: {type: "object", properties: {ids: {type: "array"}}}}, {ids: [1]}), null);
  assert.equal(formFields(form, {id: 1, attributes: {age: {bad: 2}}}), null);
});

test("validates required fields, typed options, ranges and dates", () => {
  assert.equal(fieldError({type: "boolean", value: false, required: true}, strings), "");
  assert.equal(fieldError({type: "string", value: "", required: true}, strings), strings.formRequired);
  assert.equal(fieldError({type: "integer", value: "2", enum: [1, 2]}, strings), strings.formChoice);
  assert.equal(fieldError({type: "number", value: 3, maximum: 2}, strings), strings.formRange);
  assert.equal(fieldError({type: "string", format: "date", value: "2026-02-30"}, strings), strings.formDate);
  assert.equal(fieldError({type: "string", format: "date", value: "2026-11-05"}, strings), "");
});

test("JSON approval drafts must be objects and must preserve false and null", () => {
  for (const text of ["null", "[]", "42", '"text"', "invalid"]) assert.equal(parseApprovalDraft(text).ok, false);
  assert.deepEqual(parseApprovalDraft('{"enabled":false,"value":null}'), {ok: true, value: {enabled: false, value: null}});
});

test("integer controls reject values beyond JavaScript safe integer precision", () => {
  assert.ok(fieldError({type: "integer", value: 9007199254740992}, strings));
});


test("durable drafts preserve empty enum, boolean and numeric keys for save/reload", () => {
  const days = {type: "integer", enum: [0, 15, 30, 60], path: ["days"], required: true};
  const vip = {type: "boolean", path: ["vip"], required: true};
  const number = {type: "integer", path: ["number"], value: 25, required: true};
  let values = {days: 60, vip: false, number: 25};
  values = setFormValue(values, days.path, parseChoiceValue(days, "", {preserveEmpty: true}));
  values = setFormValue(values, vip.path, parseChoiceValue(vip, "", {preserveEmpty: true}));
  values = setFormValue(values, number.path, parseFieldValue(number, "", {preserveEmpty: true}));
  assert.deepEqual(JSON.parse(JSON.stringify(values)), {days: null, vip: null, number: null});
  assert.equal(fieldError({...days, value: values.days}, strings), strings.formRequired);
  assert.equal(parseChoiceValue(days, "0", {preserveEmpty: true}), 0);
  assert.equal(parseChoiceValue(vip, "1", {preserveEmpty: true}), false);
  assert.equal(parseChoiceValue(days, ""), undefined); // Legacy optional omission remains intact.
});
