import {test} from "node:test";
import assert from "node:assert/strict";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {WorkingIndicator} from "../../app/javascript/wulin_agent/ui/activity";
import {ToolStatus, TOOL_STATUSES} from "../../app/javascript/wulin_agent/components/ToolStatus";
import {Suggestion} from "../../app/javascript/wulin_agent/ui/suggestion";

const render = (element) => renderToStaticMarkup(element);

test("every host status is drawn with the host label and tone class", () => {
  for (const [status, mark] of Object.entries(TOOL_STATUSES)) {
    const html = render(createElement(ToolStatus, {status}));
    assert.match(html, new RegExp(`wulin-agent-status--${status}"><span aria-hidden="true"><span class="status-mark" data-status="${mark.phase}"`));
    assert.ok(html.endsWith(`</span>${mark.label}</span>`));
    assert.doesNotMatch(html, /#[0-9a-f]{6}/i);
  }
});

test("unknown statuses and inherited keys render nothing", () => {
  assert.equal(render(createElement(ToolStatus, {status: "constructor"})), "");
});

test("the working indicator announces only the host label", () => {
  const html = render(createElement(WorkingIndicator, {label: "Processing"}));
  assert.match(html, /<span role="status" class="lattice-loader" data-status="working"/);
  assert.match(html, /<span class="lattice-loader__sr">Processing<\/span>/);
  assert.doesNotMatch(html, /in progress/);
});

test("a suggestion is one labelled button and takes its colors from host tokens", () => {
  const html = render(createElement(Suggestion, {label: "View details", onSelect() {}}));
  assert.match(html, /class="spotlight-card wulin-agent-suggestion"/);
  assert.equal(html.match(/<button/g).length, 1);
  assert.match(html, /--spotlight-card-surface:var\(--wulin-agent-bg\)/);
  assert.doesNotMatch(html.replace(/url\([^)]*\)/g, ""), /#[0-9a-f]{6}/i);
});
