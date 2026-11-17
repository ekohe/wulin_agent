import {test} from "node:test";
import assert from "node:assert/strict";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {RichText} from "../../app/javascript/wulin_agent/components/RichText";
import {ExecutionStep, diagnosticJSON} from "../../app/javascript/wulin_agent/components/ExecutionStep";
import {RecordResult} from "../../app/javascript/wulin_agent/components/RecordResult";
import {CopyButton} from "../../app/javascript/wulin_agent/components/CopyButton";

test("notes use the shared Markdown renderer including tables and strong text", () => {
  const html = renderToStaticMarkup(createElement(RichText, {text: "**Saved**\n\n|Name|Role|\n|---|---|\n|Example|PM|"}));
  assert.match(html, /<strong>Saved<\/strong>/);
  assert.match(html, /<table>/);
  assert.doesNotMatch(html, /\*\*Saved\*\*/);
});

test("diagnostics are labelled disclosures with keyboard-scrollable, redacted JSON", () => {
  const html = renderToStaticMarkup(createElement(ExecutionStep, {tool: {toolName: "host_query", args: {secret_token: "do-not-show"}, result: {rows: [], total: 0}}}));
  assert.match(html, /Parameters · JSON/);
  assert.doesNotMatch(html, /<pre/);
  assert.match(diagnosticJSON({secret_token: "do-not-show"}), /\[redacted\]/);
  assert.doesNotMatch(html, /do-not-show/);
});

test("record summaries distinguish submitted values from verified persisted fields", () => {
  const result = {success: true, receipt: {version: 1, operation: "create", resource: "Equipment", id: 12}, record: {version: 1, state: "submitted", fields: [{name: "name", label: "Name", value: "Camera", requested: true}]}};
  const html = renderToStaticMarkup(createElement(RecordResult, {result}));
  assert.match(html, /Camera/);
  assert.match(html, /Submitted values/);
  assert.match(html, /Saved record details are not available/);
});

test("copy has one concise visible label and retains its contextual title", () => {
  const html = renderToStaticMarkup(createElement(CopyButton, {label: "Copy saved draft", text: "Saved data"}));
  assert.match(html, /title="Copy saved draft"/);
  assert.match(html, /aria-label="Copy"/);
  assert.match(html, />Copy<\/button>/);
  assert.doesNotMatch(html, />Copy result<|>Copy saved draft</);
});

test("scope disclosures render readable filters rather than JSON", async () => {
  const {DataScope} = await import("../../app/javascript/wulin_agent/components/DataScope");
  const html = renderToStaticMarkup(createElement(DataScope, {scope: {source: "resources", filters: [{column: "active", label: "Active", operator: "equals", value: false}]}}));
  assert.match(html, /Active = false/);
  assert.doesNotMatch(html, /<pre|<code/);
});
