"""Immutable value references. Providers declare presentation; models select refs."""

import hashlib
import json
import logging
import re
import uuid
from collections.abc import Mapping


logger = logging.getLogger(__name__)


class UnsupportedReferenceSource(ValueError):
    """A source projection cannot satisfy the reference contract."""


def display_text(value, fallback=""):
    """Missing/null/empty display text uses a fallback; other types are invalid."""
    if value is None or value == "":
        return fallback
    if not isinstance(value, str):
        raise UnsupportedReferenceSource("invalid_display_metadata")
    return value


def normalize_reference_field(field):
    if not isinstance(field, Mapping) or set(field) - {
        "path",
        "format",
        "label",
        "context",
    }:
        raise UnsupportedReferenceSource("invalid_field_projection")
    path = field.get("path")
    if (
        not isinstance(path, str)
        or not path.startswith("/")
        or re.search(r"~(?![01])", path)
    ):
        raise UnsupportedReferenceSource("invalid_field_path")
    if field.get("format") != "decimal":
        raise UnsupportedReferenceSource("unsupported_presentation")
    return {
        **field,
        "label": display_text(field.get("label"), path),
        "context": display_text(field.get("context")),
    }


TOOL_NAME = "read_value_references"
TOOL = {
    "name": TOOL_NAME,
    "description": (
        "Read trusted exact-value references from captured results and action receipts. "
        "Call this before citing an exact numeric value. Each item includes its id, immutable "
        "source sequence, field path, context. Choose the relevant source; "
        "insert [[value:ID]] using its id verbatim into normal prose, never copy or calculate the value. "
        "This reads recorded facts; it does not query live state or prepare a draft."
    ),
    "parameters": {"type": "object", "properties": {}, "additionalProperties": False},
}


def pointer_value(value, pointer):
    if not isinstance(pointer, str) or not pointer.startswith("/"):
        raise ValueError("Expected a JSON Pointer")
    for token in pointer[1:].split("/"):
        if re.search(r"~(?![01])", token):
            raise ValueError("Invalid JSON Pointer escape")
        key = token.replace("~1", "/").replace("~0", "~")
        if isinstance(value, list) and re.fullmatch(r"0|[1-9]\d*", key):
            value = value[int(key)]
        elif isinstance(value, dict):
            value = value[key]
        else:
            raise ValueError("Reference path is not present")
    return value


def draft_reference_fields(result):
    """Reference-profile adapter for explicitly declared decimal form fields."""
    if (
        not isinstance(result, dict)
        or type(result.get("version")) is not int
        or result.get("version") != 1
        or result.get("kind") != "draft"
    ):
        return []
    draft = result.get("payload")
    if not isinstance(draft, dict):
        return []
    form = draft.get("form")
    if (
        not isinstance(form, dict)
        or type(form.get("version")) is not int
        or form.get("version") != 1
    ):
        return []
    fields = []

    def visit(schema, path):
        if not isinstance(schema, dict):
            return
        if schema.get("type") == "object":
            properties = schema.get("properties", {})
            if not isinstance(properties, dict):
                return
            for key, child in properties.items():
                visit(child, [*path, key])
        elif schema.get("type") == "string" and schema.get("format") == "decimal":
            pointer = "/values/" + "/".join(
                key.replace("~", "~0").replace("/", "~1") for key in path
            )
            fields.append(
                {
                    "path": pointer,
                    "format": "decimal",
                    "label": display_text(schema.get("title"), ".".join(path)),
                    "context": " · ".join(
                        filter(
                            None,
                            [
                                display_text(draft.get("title")),
                                display_text(draft.get("status")),
                            ],
                        )
                    ),
                }
            )

    visit(form.get("schema"), [])
    return fields


def reference_catalog(events, turn, conversation, project):
    statuses = {
        event["turnId"]: event["payload"]["status"]
        for event in events
        if event["type"] == "terminal"
    }
    references = []
    for event in events:
        if event["type"] == "result":
            if event["turnId"] != turn and statuses.get(event["turnId"]) != "completed":
                continue
            result = event["payload"]
        elif event["type"] == "operation":
            result = event["payload"]["result"]
        else:
            continue
        if (
            not isinstance(result, dict)
            or type(result.get("version")) is not int
            or result.get("version") != 1
            or result.get("role") != "answer"
            or not isinstance(result.get("id"), str)
            or not result["id"]
            or not isinstance(result.get("payload"), dict)
        ):
            continue
        try:
            projected = project(result)
            if isinstance(projected, (str, bytes, Mapping)):
                raise UnsupportedReferenceSource("invalid_projection_shape")
            try:
                iterator = iter(projected)
            except TypeError as error:
                raise UnsupportedReferenceSource("invalid_projection_shape") from error
            fields = [normalize_reference_field(field) for field in iterator]
        except UnsupportedReferenceSource:
            # Never log source values or labels. A rejected source must not make
            # unrelated valid sources disappear from the issued manifest.
            logger.warning(
                "Reference source rejected: seq=%s reason=unsupported_projection",
                event["seq"],
            )
            continue
        for field in fields:
            try:
                value = pointer_value(result["payload"], field["path"])
            except (KeyError, IndexError, ValueError, TypeError):
                continue
            if not isinstance(value, str) or not re.fullmatch(
                r"-?[0-9]+(?:\.[0-9]+)?", value
            ):
                continue
            source = {
                "seq": event["seq"],
                "eventType": event["type"],
                "resultId": result["id"],
            }
            identity = json.dumps([conversation, source, field["path"]], sort_keys=True)
            key = (
                f"v{event['seq']}_{hashlib.sha256(identity.encode()).hexdigest()[:16]}"
            )
            references.append(
                {
                    "id": key,
                    "source": source,
                    "path": field["path"],
                    "format": "decimal",
                    "value": value,
                    "label": field["label"],
                    "context": field["context"],
                }
            )
    return {
        "version": 1,
        "id": str(uuid.uuid4()),
        "kind": "value_references",
        "role": "context",
        "payload": {"version": 1, "references": references},
    }
