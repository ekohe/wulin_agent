// The host supplies versioned schema and controlled values. Unsupported shapes
// return null so each host can choose its own fallback.
import {parseExactNumber, isChartNumber} from "./analysisNumbers.js";
export function formFields(form, values) {
  if (form?.version !== 1 || !values || typeof values !== "object" || Array.isArray(values)) return null;
  const fields = [];
  function visit(schema, value, path = [], required = false) {
    if (!schema || typeof schema !== "object" || Array.isArray(schema) || schema.oneOf || schema.anyOf || schema.allOf || schema.$ref) return false;
    if ([schema.title, schema.description].some((text) => text != null && typeof text !== "string")) return false;
    if (schema.type === "object") {
      if (!value || typeof value !== "object" || Array.isArray(value)) return false;
      const properties = schema.properties || {};
      if (typeof properties !== "object" || Array.isArray(properties) ||
          (schema.required != null && (!Array.isArray(schema.required) || schema.required.some(key => typeof key !== "string" || !Object.hasOwn(properties, key))))) return false;
      if (Object.keys(value).some((key) => !Object.hasOwn(properties, key))) return false;
      // JSONB storage does not retain object-key order. Hosts can supply an
      // explicit order annotation; malformed annotations use the JSON fallback.
      const order = schema["x-field-order"] ?? Object.keys(properties);
      if (!Array.isArray(order) || new Set(order).size !== order.length ||
          order.length !== Object.keys(properties).length || order.some((key) => !Object.hasOwn(properties, key))) return false;
      return order.every((key) => {
        const property = properties[key];
        if (!Object.hasOwn(value, key) && property?.type === "object" && !schema.required?.includes(key)) return true;
        return visit(property, value[key], [...path, key], Boolean(schema.required?.includes(key)));
      });
    }
    if (!["string", "integer", "number", "boolean"].includes(schema.type)) return false;
    if (value != null && typeof value === "object") return false;
    if (schema.enum && (!Array.isArray(schema.enum) || schema.enum.some((item) => item !== null && typeof item === "object"))) return false;
    fields.push({...schema, required, path, value});
    return true;
  }
  return visit(form.schema, values) && fields.length ? fields : null;
}

export function setFormValue(values, path, value) {
  const [key, ...rest] = path;
  const next = {...values};
  const updated = rest.length ? setFormValue(Object.hasOwn(values, key) ? values[key] : {}, rest, value) : value;
  if (updated === undefined) delete next[key];
  else Object.defineProperty(next, key, {value: updated, enumerable: true, writable: true, configurable: true});
  return next;
}

export function parseFieldValue(field, text, {preserveEmpty = false} = {}) {
  if (field.type === "integer" || field.type === "number") {
    if (text.trim() === "") return preserveEmpty || field.value === null ? null : undefined;
    return parseExactNumber(text.trim());
  }
  return text;
}

export function parseChoiceValue(field, selection, {preserveEmpty = false} = {}) {
  if (selection === "") return preserveEmpty ? null : undefined;
  return (field.enum || [true, false])[Number(selection)];
}

export function fieldError(field, messages) {
  if (field.readOnly) return "";
  const value = field.value;
  if (value == null || value === "") return field.required ? messages.formRequired : "";
  if (field.enum && !field.enum.includes(value)) return messages.formChoice;
  if ((field.type === "number" || field.type === "integer") &&
      (!isChartNumber(value) || (field.type === "integer" && !Number.isSafeInteger(value)))) return messages.formNumber;
  if (field.type === "boolean" && typeof value !== "boolean") return messages.formChoice;
  if (field.type === "string" && typeof value !== "string") return messages.formText;
  if (field.format === "decimal" && !/^-?\d+(\.\d+)?$/.test(value)) return messages.formNumber;
  if (field.format === "date" && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value)) return messages.formDate;
  if (field.format === "date-time" && Number.isNaN(Date.parse(value))) return messages.formDate;
  if ((field.minimum != null && value < field.minimum) || (field.maximum != null && value > field.maximum)) return messages.formRange;
  return "";
}
