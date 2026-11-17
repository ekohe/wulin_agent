import {test} from "node:test";
import assert from "node:assert/strict";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {RichText, SupportingText} from "../../packages/response-ui/src/index.js";
import {measureOverflow} from "../../packages/response-ui/src/overflow.js";

const record = "A saved record.\n\n| Field | Saved value |\n| --- | --- |\n| ID | 15 |\n| Name | **Arsa** |\n| Active | false |\n| Amount | 90071992547409.93 |\n\nDefaults came from the host.";
const labels = ["ID", "Name", "Active", "Amount"];
const render = (text, fieldLabels) => renderToStaticMarkup(createElement(RichText, {text, fieldLabels}));

test("record notes transpose only declared field tables and retain cells, caption and explanation", () => {
  const html = render(record, labels);
  assert.match(html, /<caption>Saved value<\/caption>/);
  assert.match(html, /<th>ID<\/th>[\s\S]*<th>Name<\/th>[\s\S]*<th>Active<\/th>/);
  assert.match(html, /<td><strong>Arsa<\/strong><\/td>/);
  assert.match(html, /<td>false<\/td>[\s\S]*<td>90071992547409\.93<\/td>/);
  assert.equal((html.match(/<tr>/g) || []).length, 2);
  assert.match(html, /Defaults came from the host/);
});

test("unrelated, ambiguous and undeclared Markdown tables retain their original orientation", () => {
  assert.equal((render(record).match(/<tr>/g) || []).length, 5);
  const unrelated = "| Question | Answer |\n|---|---|\n| Why? | Because |\n| Next? | Review |";
  assert.equal((render(unrelated, labels).match(/<tr>/g) || []).length, 3);
  const duplicate = "| Field | Value |\n|---|---|\n| Name | One |\n| Name | Two |";
  assert.equal((render(duplicate, labels).match(/<tr>/g) || []).length, 3);
  const unsafe = render("| Field | Value |\n|---|---|\n| Name | <script>alert(1)</script> |", labels);
  assert.doesNotMatch(unsafe, /<script/);
  assert.match(unsafe, /alert\(1\)/);
});

test("supporting text uses a semantic style role rather than injecting emphasis or blank lines", () => {
  const html = renderToStaticMarkup(createElement(SupportingText, {}, "Empty fields: Notes."));
  assert.match(html, /class="wulin-agent-supporting-text /);
  assert.doesNotMatch(html, /<em>|<br|style=/);
});

test("overflow controls depend on measured clipping in each axis", () => {
  const box = {scrollHeight: 80, clientHeight: 80, scrollWidth: 300, clientWidth: 300};
  assert.deepEqual(measureOverflow(box), {vertical: false, horizontal: false});
  assert.deepEqual(measureOverflow({...box, scrollHeight: 500}), {vertical: true, horizontal: false});
  assert.deepEqual(measureOverflow({...box, scrollWidth: 1000}), {vertical: false, horizontal: true});
  assert.deepEqual(measureOverflow({...box, clientHeight: 0, clientWidth: 0}), {vertical: false, horizontal: false});
  assert.equal(measureOverflow({...box, scrollHeight: 81}).vertical, false);
});
