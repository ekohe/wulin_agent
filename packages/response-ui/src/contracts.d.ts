export type Scalar = null | boolean | number | string;
export type JSONValue = Scalar | JSONValue[] | {[key: string]: JSONValue};
export interface ResponseEnvelope<K extends string = string, P = Record<string, unknown>> {
  version: 1;
  id: string;
  kind: K;
  role: "answer" | "context";
  payload: P;
}
export interface FormSchema {
  type: "object" | "string" | "number" | "integer" | "boolean";
  title?: string;
  description?: string;
  properties?: Record<string, FormSchema>;
  required?: string[];
  "x-field-order"?: string[];
  enum?: Scalar[];
  format?: string;
  minimum?: number;
  maximum?: number;
  readOnly?: boolean;
}
export interface FormDescriptor {version: 1; schema: FormSchema & {type: "object"}}
export interface DraftSnapshot {
  display: "edit_draft";
  version: 1;
  id: string;
  title: string;
  revision: number;
  validated_revision?: number | null;
  status: "draft" | "validated" | "committed" | "cancelled" | "expired";
  form: FormDescriptor;
  values: Record<string, JSONValue>;
  field_errors: Record<string, string | string[]>;
  changes: {field: string; label: string; before: Scalar; after: Scalar}[];
  expires_at?: string;
}
export type DraftAction = "save" | "validate" | "commit" | "cancel" | null;
export interface TemporalScope {
  version: 1;
  calendar: "gregorian";
  grain: "day" | "month";
  timezone: string;
  period: {from?: string; to?: string};
  completeness: "unknown";
  missing_periods: "omit";
}

// References bind display to an immutable host event, not a raw-text match.
export interface TrustedValueReference {
  id: string;
  source: {seq: number; eventType: "result" | "operation"; resultId: string};
  path: string;
  format: "decimal";
  value: string;
  label: string;
  context: string;
}
export interface ValueReferenceSet {version: 1; references: TrustedValueReference[]}
