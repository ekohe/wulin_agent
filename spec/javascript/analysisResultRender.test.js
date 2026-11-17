import {test} from "node:test";
import assert from "node:assert/strict";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {AnalysisResult} from "../../app/javascript/wulin_agent/components/AnalysisResult";

const base = {display: "analysis", version: 1, title: "Count", presentation: {type: "table", reason: "unsupported_chart"}, dataset: {
  dimension: {label: "Category"}, measure: {label: "Count"}, rows: [{id: "a", label: "A", value: 2}],
  group_count: 2, selection: {returned: 1, limited: true}, scope: {description: "Filtered records"},
}};

test("renders a readable table fallback with selection and scope", () => {
  const html = renderToStaticMarkup(createElement(AnalysisResult, {result: {...base, dataset: {...base.dataset, selected_total: 2, total: 5}}}));
  assert.match(html, /<table/);
  assert.match(html, /Filtered records/);
  assert.match(html, /Showing 1 of 2 groups/);
  assert.match(html, /requested chart is not available/);
  assert.match(html, /<summary>Data and scope<\/summary>/);
  assert.doesNotMatch(html, /selected groups total:/);
});

test("text-only and unsupported formats do not render a chart/table", () => {
  const html = renderToStaticMarkup(createElement(AnalysisResult, {result: {...base, presentation: {type: "text"}}}));
  assert.match(html, /A: 2/);
  assert.doesNotMatch(html, /<table|recharts/);
  assert.match(renderToStaticMarkup(createElement(AnalysisResult, {result: {...base, version: 2}})), /not supported/);
});
