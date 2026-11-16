"""Synthetic host adapter. Business/example data never enters shared UI code."""

import copy
import json
import sqlite3
import threading
import time
import uuid
from pathlib import Path

from host.conversation import Conflict
from host.references import draft_reference_fields
from host.values import normalize_values, patch_schema, value_errors


class Provider:
    def __init__(self, path):
        self.fixture = json.loads(
            Path(__file__).with_name("demo-data.json").read_text()
        )
        self.schema = self.fixture["schema"]
        self.lock = threading.RLock()
        self.db = sqlite3.connect(path, check_same_thread=False)
        self.db.row_factory = sqlite3.Row
        self.db.executescript("""
          CREATE TABLE IF NOT EXISTS demo_resource (id INTEGER PRIMARY KEY, body TEXT, revision INTEGER);
          CREATE TABLE IF NOT EXISTS demo_drafts (id TEXT PRIMARY KEY, owner TEXT, conversation TEXT, body TEXT);
          CREATE TABLE IF NOT EXISTS demo_receipts (id TEXT PRIMARY KEY, owner TEXT, conversation TEXT, body TEXT);
        """)
        with self.db:
            self.db.execute(
                "INSERT OR IGNORE INTO demo_resource VALUES (1,?,0)",
                (json.dumps(self.fixture["values"]),),
            )

    def tools(self, owner, conversation):
        return [
            {
                "effect": "read",
                "definition": {
                    "name": "inspect_sample",
                    "description": "Read synthetic category quantities with a complete denominator.",
                    "parameters": {
                        "type": "object",
                        "properties": {},
                        "additionalProperties": False,
                    },
                },
            },
            {
                "effect": "prepare",
                "definition": {
                    "name": "prepare_change",
                    "description": "Prepare synthetic resource settings for user review; never commits. Omit values to load the current owned settings into a draft. Values is a field patch on current owned settings: omitted fields retain their values; optional fields can be explicitly cleared with null. Never invent missing values.",
                    "parameters": {
                        "type": "object",
                        "properties": {"values": patch_schema(self.schema)},
                        "additionalProperties": False,
                    },
                },
            },
            {
                "effect": "read",
                "definition": {
                    "name": "read_current_draft",
                    "description": "Read the owned current draft status and recorded values. This does not prepare a draft or query live resource values.",
                    "parameters": {
                        "type": "object",
                        "properties": {"draft_id": {"type": "string"}},
                        "required": ["draft_id"],
                        "additionalProperties": False,
                    },
                },
            },
        ]

    reference_fields = staticmethod(draft_reference_fields)

    def validate(self, result):
        if result["kind"] == "analysis" and result["payload"]["display"] == "analysis":
            return
        if result["kind"] == "draft" and result["payload"]["display"] == "edit_draft":
            return
        raise ValueError("Unsupported example result")

    def wrap(self, value):
        return {
            "version": 1,
            "id": value["id"],
            "kind": "draft",
            "role": "answer",
            "payload": value,
        }

    def errors(self, values):
        return value_errors(self.schema, values)

    def receipts(self, owner, conversation):
        with self.lock:
            return [
                json.loads(row[0])
                for row in self.db.execute(
                    "SELECT body FROM demo_receipts WHERE owner=? AND conversation=? ORDER BY rowid",
                    (owner, conversation),
                )
            ]

    def invoke(self, name, arguments, owner, conversation):
        if name == "read_current_draft" and set(arguments) == {"draft_id"}:
            value = self.draft(owner, conversation, arguments["draft_id"])
            return {**value, "id": str(uuid.uuid4()), "role": "context"}
        if name == "inspect_sample" and not arguments:
            result = copy.deepcopy(self.fixture["analysis"])
            result["id"] = str(uuid.uuid4())
            return result
        if name != "prepare_change" or set(arguments) - {"values"}:
            raise ValueError("Unsupported tool arguments")
        with self.lock, self.db:
            resource = self.db.execute(
                "SELECT * FROM demo_resource WHERE id=1"
            ).fetchone()
            base = json.loads(resource["body"])
            values = normalize_values(
                self.schema, arguments.get("values", {}), base=base
            )
            errors = self.errors(values)
            value = {
                "display": "edit_draft",
                "version": 1,
                "id": str(uuid.uuid4()),
                "title": "Review sample settings",
                "revision": 0,
                "validated_revision": None,
                "status": "draft",
                "values": values,
                "form": {"version": 1, "schema": self.schema},
                "changes": [],
                "field_errors": errors,
                "base_values": base,
                "entity_revision": resource["revision"],
                "expires_at_epoch": time.time() + 3600,
            }
            self.db.execute(
                "INSERT INTO demo_drafts VALUES (?,?,?,?)",
                (value["id"], owner, conversation, json.dumps(value)),
            )
            return self.wrap(value)

    def draft(self, owner, conversation, key, request=None):
        with self.lock, self.db:
            row = self.db.execute(
                "SELECT body FROM demo_drafts WHERE id=? AND owner=? AND conversation=?",
                (key, owner, conversation),
            ).fetchone()
            if not row:
                raise LookupError("Draft not found")
            value = json.loads(row["body"])
            entity_revision = self.db.execute(
                "SELECT revision FROM demo_resource WHERE id=1"
            ).fetchone()[0]
            if (
                value["status"] not in {"committed", "cancelled", "expired"}
                and entity_revision != value["entity_revision"]
            ):
                value["status"] = "expired"
            if (
                value["status"] not in {"committed", "cancelled", "expired"}
                and time.time() >= value["expires_at_epoch"]
            ):
                value["status"] = "expired"
            if request is not None:
                action = request.get("action")
                if set(request) - {"action", "revision", "values"} or (
                    "values" in request and action not in {"save", "validate"}
                ):
                    raise ValueError("Only editing actions accept values")
                if (
                    type(request.get("revision")) is not int
                    or request["revision"] != value["revision"]
                ):
                    raise Conflict("Draft changed; reload current state")
                if value["status"] == "committed" and action == "commit":
                    return self.wrap(value)
                if value["status"] in {"committed", "cancelled", "expired"}:
                    raise Conflict("Draft is terminal")
                if action in {"save", "validate"}:
                    values = normalize_values(self.schema, request.get("values"))
                    errors = self.errors(values)
                    value.update(
                        values=values,
                        field_errors=errors,
                        status="draft",
                        revision=value["revision"] + 1,
                        validated_revision=None,
                        changes=[],
                    )
                    if action == "validate" and not errors:
                        value.update(
                            status="validated",
                            validated_revision=value["revision"],
                            changes=[
                                {
                                    "field": field,
                                    "label": self.schema["properties"][field].get(
                                        "title", field
                                    ),
                                    "before": value["base_values"][field],
                                    "after": current,
                                }
                                for field, current in value["values"].items()
                                if type(current)
                                is not type(value["base_values"][field])
                                or current != value["base_values"][field]
                            ],
                        )
                elif action == "commit":
                    if (
                        value["status"] != "validated"
                        or value["validated_revision"] != value["revision"]
                        or self.errors(value["values"])
                    ):
                        raise Conflict("Validate this exact revision before confirming")
                    changed = self.db.execute(
                        "UPDATE demo_resource SET body=?, revision=revision+1 WHERE id=1 AND revision=?",
                        (json.dumps(value["values"]), value["entity_revision"]),
                    )
                    if changed.rowcount != 1:
                        raise Conflict("Resource changed; prepare a fresh draft")
                    value["status"] = "committed"
                elif action == "cancel":
                    value["status"] = "cancelled"
                else:
                    raise ValueError("Unsupported draft action")
            self.db.execute(
                "UPDATE demo_drafts SET body=? WHERE id=?", (json.dumps(value), key)
            )
            if request is not None:
                receipt = {
                    "version": 1,
                    "id": str(uuid.uuid4()),
                    "action": action,
                    "sourceId": key,
                    "result": self.wrap(value),
                }
                self.db.execute(
                    "INSERT INTO demo_receipts VALUES (?,?,?,?)",
                    (receipt["id"], owner, conversation, json.dumps(receipt)),
                )
            return self.wrap(value)
