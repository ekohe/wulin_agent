import {test} from "node:test";
import assert from "node:assert/strict";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {StructuredForm} from "../../app/javascript/wulin_agent/components/StructuredForm";
import {formFields} from "../../app/javascript/wulin_agent/structuredForm";

test("renders labelled typed controls, readonly identity and accessible field errors", () => {
  const form = {version: 1, schema: {type: "object", properties: {
    id: {type: "integer", readOnly: true},
    age: {type: "integer", title: "Age"},
    enabled: {type: "boolean", title: "Enabled"},
    job: {type: "string", enum: ["Developer", "PM"]},
  }}};
  const value = {id: 1, age: 2.5, enabled: false, job: "PM"};
  const html = renderToStaticMarkup(createElement(StructuredForm, {fields: formFields(form, value), value, onChange() {}}));
  assert.match(html, /disabled=""/);
  assert.match(html, /inputMode="numeric"/);
  assert.match(html, /aria-invalid="true"/);
  assert.match(html, /role="alert"/);
  assert.match(html, /<label for="[^"]+">Age<\/label>/);
  assert.match(html, /<span[^>]*>false<\/span>/);
  assert.match(html, /<span[^>]*>PM<\/span>/);
});
