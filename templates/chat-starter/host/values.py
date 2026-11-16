"""Scalar reference-profile input contracts, derived from host field metadata."""

import copy
import math
import re


def patch_schema(schema):
    result = copy.deepcopy(schema)
    required = set(result.pop("required", []))
    result["additionalProperties"] = False
    for name, field in result["properties"].items():
        if name not in required:
            field["type"] = [field["type"], "null"]
            if "enum" in field and None not in field["enum"]:
                field["enum"].append(None)
    return result


def normalize_values(schema, supplied, *, base=None):
    properties = schema["properties"]
    if not isinstance(supplied, dict) or set(supplied) - set(properties):
        raise ValueError("Values must contain only declared fields")
    for value in supplied.values():
        if isinstance(value, (dict, list)):
            raise ValueError("Reference fields require scalar values")
        if type(value) in {int, float} and (
            abs(value) > 2**53 - 1 or not math.isfinite(value)
        ):
            raise ValueError("Value exceeds the safe JSON number boundary")
    if base is not None:
        return {**copy.deepcopy(base), **copy.deepcopy(supplied)}
    if set(schema.get("required", [])) - set(supplied):
        raise ValueError("Required fields are missing")
    return {name: copy.deepcopy(supplied.get(name)) for name in properties}


def value_errors(schema, values):
    values = normalize_values(schema, values)
    errors = {}
    for name, field in schema["properties"].items():
        value = values[name]
        if value is None and name not in schema.get("required", []):
            continue
        validators = {
            "string": lambda v: isinstance(v, str),
            "integer": lambda v: type(v) is int and abs(v) <= 2**53 - 1,
            "boolean": lambda v: type(v) is bool,
        }
        valid = validators[field["type"]](value)
        if field.get("format") == "decimal":
            valid = isinstance(value, str) and bool(
                re.fullmatch(r"-?[0-9]+(?:\.[0-9]+)?", value)
            )
        if valid and "enum" in field:
            valid = any(
                type(value) is type(item) and value == item for item in field["enum"]
            )
        if valid and "pattern" in field:
            valid = (
                isinstance(value, str)
                and re.search(field["pattern"], value, re.ASCII) is not None
            )
        if valid and "minimum" in field:
            valid = value >= field["minimum"]
        if not valid:
            errors[name] = "Use the declared field type and constraints"
    return errors
