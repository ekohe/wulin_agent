// Deterministic presentation examples. No controller names, queries or write URLs.
export const previewAnalysis = {
  display: "analysis", version: 1, title: "Top 5 customers by placements",
  dataset: {
    dimension: {name: "customer", label: "Customer", type: "nominal"},
    measure: {name: "placements", label: "Placements", additive: true, partitioned: true, precision: 0},
    rows: [
      {id: "a", label: "Northstar Media", value: 250},
      {id: "b", label: "Atlas Group", value: 200},
      {id: "c", label: "Meridian", value: 150},
      {id: "d", label: "Brightline", value: 100},
      {id: "e", label: "Summit Partners", value: 100},
    ],
    scope: {source: "preview", source_label: "Illustrative data", coverage: "complete", description: "All placements · October 2026 · illustrative data"},
    group_count: 8, total: 1000, selected_total: 800, selection: {returned: 5, limited: true},
  },
  presentation: {type: "donut", task: "composition", composition: {
    basis: "matching_scope", denominator: 1000,
    parts: [
      {id: "a", label: "Northstar Media", value: 250, share: .25, kind: "entity"},
      {id: "b", label: "Atlas Group", value: 200, share: .2, kind: "entity"},
      {id: "c", label: "Meridian", value: 150, share: .15, kind: "entity"},
      {id: "d", label: "Brightline", value: 100, share: .1, kind: "entity"},
      {id: "e", label: "Summit Partners", value: 100, share: .1, kind: "entity"},
      {id: "__remainder__", label: "Others", value: 200, share: .2, kind: "remainder", group_count: 3},
    ],
  }},
};
export function createPreviewDraft() {
  return {
    display: "edit_draft", version: 1, id: "preview-only", title: "Edit account settings",
    status: "draft", revision: 1, validated_revision: null, expires_at: "2099-01-01T00:00:00Z",
    values: {owner: "Alex Morgan", terms: 30, budget: "12500.00", active: true},
    field_errors: {}, changes: [],
    form: {version: 1, schema: {type: "object", required: ["owner", "terms"], properties: {
      owner: {type: "string", title: "Account owner"},
      terms: {type: "integer", title: "Payment terms (days)", enum: [15, 30, 60]},
      budget: {type: "string", format: "decimal", title: "Budget (USD)", description: "Decimal precision is preserved."},
      active: {type: "boolean", title: "Active"},
    }}},
  };
}
export function previewDraftAction(draft, values, action) {
  if (!action) return createPreviewDraft();
  const changes = Object.entries(values).filter(([key, value]) => value !== createPreviewDraft().values[key])
    .map(([field, after]) => ({field, label: draft.form.schema.properties[field].title, before: createPreviewDraft().values[field], after}));
  const revision = draft.revision + 1;
  return {...draft, values, changes, revision,
    status: action === "validate" ? "validated" : action === "commit" ? "committed" : action === "cancel" ? "cancelled" : "draft",
    validated_revision: action === "validate" ? revision : null};
}

export const previewRecord = {
  success: true, receipt: {version: 1, operation: "create", resource: "Equipment", id: "example"},
  record: {version: 1, state: "saved", fields: [
    {name: "name", label: "Name", value: "Camera", requested: true, origin: "saved"},
    {name: "quantity", label: "Quantity", value: 4, requested: true, origin: "saved"},
    {name: "active", label: "Active", value: false, requested: false, origin: "saved"},
  ]},
};
export const previewApproval = {
  args: {controller: "example", attributes: {name: "Camera", category: "Video"}},
  form: {version: 1, schema: {type: "object", properties: {
    controller: {type: "string", title: "Resource", readOnly: true},
    attributes: {type: "object", properties: {name: {type: "string", title: "Name"}, category: {type: "string", title: "Category", enum: ["Video", "Audio"]}}},
  }}},
};
