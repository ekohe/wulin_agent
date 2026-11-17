import {test} from "node:test";
import assert from "node:assert/strict";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {OpenUIResult} from "../../app/javascript/wulin_agent/openui/OpenUIResult";
import {ResponseTabs} from "../../app/javascript/wulin_agent/components/ResponseTabs";

const source = {
  display: "analysis",
  version: 1,
  title: "Example",
  dataset: {
    dimension: {type: "nominal", label: "Group"},
    measure: {label: "Count"},
    scope: {description: "Authorized scope"},
    rows: [
      {id: "one", label: "Same", value: 2},
      {id: "two", label: "Same", value: 3},
    ],
    group_count: 2,
    total: 5,
    selection: {returned: 2, limited: false},
  },
  presentation: {type: "table"},
};
const result = {
  display: "openui",
  version: 1,
  library: "wulin-ui",
  ui: 'root = Stack([Card("Summary", [Metric("a", "total"), DataTable("a")])])',
  sources: {a: source},
};

test("real OpenUI Renderer composes custom cards, authoritative metrics and tables", () => {
  const html = renderToStaticMarkup(createElement(OpenUIResult, {result}));
  assert.match(html, /Generated response/);
  assert.match(html, />Summary<\/h3>/);
  assert.match(html, /Total · Count/);
  assert.match(html, /Authorized scope/);
  assert.match(html, /<table/);
  assert.match(html, /one/);
  assert.match(html, /two/);
});

test("the host's Tabs override draws OpenUI tabs with its own tab widget", () => {
  const ui = 'root = Stack([Tabs([Tab("Total", [Metric("a", "total")]), Tab("Rows", [DataTable("a")])])])';
  const html = renderToStaticMarkup(createElement(OpenUIResult, {result: {...result, ui}}));
  assert.match(html, /wulin-ui-tabs/);
  assert.match(html, />Total<\/button>/);
  assert.match(html, />Rows<\/button>/);
  assert.match(html, /<table/);
});

test("invalid programs expose fallback and streaming does not enable draft controls", () => {
  const html = renderToStaticMarkup(
    createElement(OpenUIResult, {
      result: {...result, ui: 'root = Stack([Analysis("missing")])'},
    }),
  );
  assert.match(html, /original results remain available/);
  const preview = renderToStaticMarkup(
    createElement(OpenUIResult, {result: {...result, streaming: true}}),
  );
  assert.match(preview, /disabled=""/);
  assert.match(preview, /Loading details/);
  assert.doesNotMatch(preview, /<table/);
});

test("tabs have one keyboard entry and a labelled focusable panel", () => {
  const html = renderToStaticMarkup(
    createElement(ResponseTabs, {
      items: [
        {label: "Chart", content: "Chart content"},
        {label: "Details", content: "Rows"},
      ],
    }),
  );
  assert.equal((html.match(/role="tab"[^>]*tabindex="0"/g) || []).length, 1);
  assert.match(html, /role="tab"[^>]*tabindex="-1"/);
  assert.match(html, /role="tabpanel"[^>]*aria-labelledby=/);
  assert.match(html, /role="tabpanel"[^>]*hidden=""/);
});

test("v2 summaries stay before the primary view, without duplication, and warnings remain visible", () => {
  const ranked = {
    ...source,
    presentation: {type: "table", task: "ranking"},
    dataset: {
      ...source.dataset,
      rows: [
        {id: "one", label: "First", value: 3},
        {id: "two", label: "Second", value: 2},
      ],
      measure: {label: "Count", additive: true, partitioned: true},
      scope: {description: "All", coverage: "complete"},
    },
  };
  const html = renderToStaticMarkup(
    createElement(OpenUIResult, {
      result: {
        ...result,
        library: "wulin-ui",
        sources: {a: ranked},
        ui: 'root = Stack([Analysis("a"), Summary("a"), Notice("warning", "Review source coverage")])',
      },
    }),
  );
  assert.equal((html.match(/First leads with 3/g) || []).length, 1);
  assert.ok(html.indexOf("First leads") < html.indexOf("<table"));
  assert.match(html, /role="alert"/);
  assert.match(html, /Review source coverage/);
});

test("draft prose remains available without claiming current submission status", () => {
  const draft = {
    display: "edit_draft",
    version: 1,
    id: "d",
    title: "Equipment change",
    status: "draft",
    revision: 0,
    field_errors: {},
    changes: [],
    values: {quantity: 4},
    form: {
      version: 1,
      schema: {
        type: "object",
        properties: {quantity: {type: "integer", title: "Quantity"}},
      },
    },
  };
  const html = renderToStaticMarkup(
    createElement(OpenUIResult, {
      result: {
        ...result,
        sources: {d: draft},
        ui: 'root = Stack([Text("Original preparation note"), DraftEditor("d")])',
      },
    }),
  );
  assert.match(html, /Original preparation note/);
  assert.match(html, /Assistant notes/);
  assert.doesNotMatch(html, /original results remain available/);
});
