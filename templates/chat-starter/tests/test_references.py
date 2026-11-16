import copy
import json
import tempfile
import unittest
from pathlib import Path

from examples.demo_provider import Provider
from host.conversation import Conversations
from host.references import (
    TOOL_NAME,
    draft_reference_fields,
    pointer_value,
    reference_catalog,
)
from host.server import Runtime


class ReferenceTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.path = str(Path(self.temp.name) / "chat.sqlite3")
        self.store = Conversations(self.path)
        self.provider = Provider(self.path)
        self.cid = self.store.create("owner")

    def tearDown(self):
        self.provider.db.close()
        self.store.db.close()
        self.temp.cleanup()

    def captured(self, turn="first"):
        self.store.start(self.cid, "owner", turn, "Prepare")
        result = self.provider.invoke("prepare_change", {}, "owner", self.cid)
        self.store.emit(self.cid, turn, "result", result, result["id"])
        self.store.finish(self.cid, turn, "completed")
        return result

    def catalog(self, turn="next"):
        return reference_catalog(
            self.store.events(self.cid, "owner"),
            turn,
            self.cid,
            self.provider.reference_fields,
        )

    def test_explicit_metadata_and_pointer_paths_not_business_names(self):
        result = {
            "version": 1,
            "kind": "draft",
            "payload": {
                "form": {
                    "version": 1,
                    "schema": {
                        "type": "object",
                        "properties": {
                            "a/b~c": {"type": "string", "format": "decimal"},
                            "identifier": {"type": "string"},
                            "date": {"type": "string", "format": "date"},
                        },
                    },
                },
                "values": {
                    "a/b~c": "-123456789012345678901234567890.9900",
                    "identifier": "2027",
                    "date": "2027-02-01",
                },
            },
        }
        fields = draft_reference_fields(result)
        self.assertEqual(len(fields), 1)
        self.assertEqual(fields[0]["path"], "/values/a~1b~0c")
        self.assertEqual(
            pointer_value(result["payload"], fields[0]["path"]),
            result["payload"]["values"]["a/b~c"],
        )
        with self.assertRaises(ValueError):
            pointer_value(result["payload"], "/values/a~2b")
        self.assertEqual(draft_reference_fields({**result, "version": 999}), [])
        self.assertEqual(
            draft_reference_fields({**result, "payload": {"form": {"version": 999}}}),
            [],
        )

    def test_legacy_events_and_recorded_values_stay_immutable_after_new_receipts(self):
        result = self.captured()
        with self.store.db:
            for row in self.store.db.execute("SELECT seq,body FROM events").fetchall():
                event = json.loads(row["body"])
                event["version"] = 1
                self.store.db.execute(
                    "UPDATE events SET body=? WHERE seq=?",
                    (json.dumps(event), row["seq"]),
                )
        before = copy.deepcopy(self.store.events(self.cid, "owner"))
        first = self.catalog()
        review = self.provider.draft(
            "owner",
            self.cid,
            result["id"],
            {
                "action": "validate",
                "revision": 0,
                "values": {
                    **result["payload"]["values"],
                    "amount": "90071992547409.99",
                },
            },
        )
        self.provider.draft(
            "owner",
            self.cid,
            result["id"],
            {"action": "commit", "revision": review["payload"]["revision"]},
        )
        Runtime(self.store, self.provider).sync_operations(self.cid, "owner")
        later = self.catalog()
        self.assertEqual(self.store.events(self.cid, "owner")[: len(before)], before)
        self.assertEqual(
            first["payload"]["references"][0], later["payload"]["references"][0]
        )
        last = later["payload"]["references"][-1]
        self.assertEqual(last["source"]["eventType"], "operation")
        self.assertIn("committed", last["context"])
        self.assertEqual(last["value"], "90071992547409.99")
        self.assertNotEqual(first["payload"]["references"][0]["id"], last["id"])
        with self.assertRaises(LookupError):
            self.store.events(self.cid, "foreign-owner")

    def test_failed_or_future_turns_cannot_supply_answer_references(self):
        self.captured()
        self.store.start(self.cid, "owner", "failed", "Prepare again")
        draft = self.provider.invoke("prepare_change", {}, "owner", self.cid)
        self.store.emit(self.cid, "failed", "result", draft, draft["id"])
        self.store.finish(self.cid, "failed", "cancelled")
        self.assertEqual(len(self.catalog()["payload"]["references"]), 1)

    def test_runtime_exposes_only_owned_host_generated_catalog(self):
        def run(messages, tools, invoke, active):
            self.assertIn(TOOL_NAME, {tool["name"] for tool in tools})
            with self.assertRaises(ValueError):
                invoke(TOOL_NAME, {"value": "fabricated"})
            draft = invoke("prepare_change", {})
            yield "result", draft
            catalog = invoke(TOOL_NAME, {})
            yield "result", catalog
            yield (
                "text",
                "Recorded value: [[value:"
                + catalog["payload"]["references"][0]["id"]
                + "]]",
            )

        self.store.start(self.cid, "owner", "live", "Prepare and cite")
        Runtime(self.store, self.provider, agent_run=run).work(
            self.cid, "owner", "live"
        )
        events = self.store.events(self.cid, "owner")
        self.assertEqual(events[-1]["payload"]["status"], "completed")
        self.assertEqual(events[-3]["payload"]["kind"], "value_references")
        self.assertIn("[[value:", events[-2]["payload"])
        self.assertEqual(
            self.provider.db.execute("SELECT revision FROM demo_resource").fetchone()[
                0
            ],
            0,
        )

    def test_adapter_cannot_forge_or_rewrite_a_host_manifest(self):
        self.captured()

        def run(messages, tools, invoke, active):
            catalog = invoke(TOOL_NAME, {})
            catalog["payload"]["references"][0]["value"] = "1.00"
            yield "result", catalog

        self.store.start(self.cid, "owner", "forged", "Cite")
        Runtime(self.store, self.provider, agent_run=run).work(
            self.cid, "owner", "forged"
        )
        events = self.store.events(self.cid, "owner")
        self.assertEqual(events[-1]["payload"]["status"], "failed")
        self.assertFalse(
            any(
                event["type"] == "result" and event["turnId"] == "forged"
                for event in events
            )
        )

    def test_nullable_display_metadata_is_normalized_before_issuance(self):
        for title in [None, ""]:
            draft = self.captured(turn="metadata" + repr(title))
            draft["payload"]["form"]["schema"]["properties"]["amount"]["title"] = title
            draft["payload"]["title"] = None
            events = [
                {"type": "result", "seq": 1, "turnId": "t", "payload": draft},
                {
                    "type": "terminal",
                    "seq": 2,
                    "turnId": "t",
                    "payload": {"status": "completed"},
                },
            ]
            original = copy.deepcopy(draft)
            refs = reference_catalog(
                events, "next", self.cid, self.provider.reference_fields
            )["payload"]["references"]
            self.assertEqual(refs[0]["label"], "amount")
            self.assertEqual(refs[0]["context"], "draft")
            self.assertEqual(refs[0]["value"], draft["payload"]["values"]["amount"])
            self.assertEqual(draft, original)

    def test_invalid_source_metadata_isolated_without_weakening_manifest_validation(
        self,
    ):
        good = self.captured()
        bad = copy.deepcopy(good)
        bad["id"] = "bad-source"
        bad["payload"]["form"]["schema"]["properties"]["amount"]["title"] = {
            "unexpected": "object"
        }
        events = [
            {"type": "result", "seq": 1, "turnId": "t", "payload": bad},
            {"type": "result", "seq": 2, "turnId": "t", "payload": good},
            {
                "type": "terminal",
                "seq": 3,
                "turnId": "t",
                "payload": {"status": "completed"},
            },
        ]
        with self.assertLogs("host.references", level="WARNING") as logs:
            refs = reference_catalog(
                events, "next", self.cid, self.provider.reference_fields
            )["payload"]["references"]
        self.assertEqual(len(refs), 1)
        self.assertEqual(refs[0]["source"]["seq"], 2)
        self.assertIn("reason=unsupported_projection", logs.output[0])
        self.assertNotIn(good["payload"]["values"]["amount"], logs.output[0])

    def test_generic_projection_labels_share_the_same_nullable_text_policy(self):
        good = self.captured()
        events = [
            {"type": "result", "seq": 1, "turnId": "t", "payload": good},
            {
                "type": "terminal",
                "seq": 2,
                "turnId": "t",
                "payload": {"status": "completed"},
            },
        ]

        def projection(result):
            return [
                {
                    "path": "/values/amount",
                    "format": "decimal",
                    "label": None,
                    "context": None,
                }
            ]

        for collection in (list, tuple, iter):

            def project(result):
                return collection(projection(result))

            refs = reference_catalog(events, "next", self.cid, project)["payload"][
                "references"
            ]
            self.assertEqual(refs[0]["label"], "/values/amount")
            self.assertEqual(refs[0]["context"], "")
