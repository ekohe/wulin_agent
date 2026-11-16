import copy
import json
import tempfile
import unittest
from pathlib import Path

from examples.demo_provider import Provider
from host.composition import Composition
from host.conversation import Conversations
from host.server import Runtime


class CompositionTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        path = str(Path(self.temp.name) / "chat.sqlite3")
        self.provider = Provider(path)
        self.store = Conversations(path)
        self.cid = self.store.create("owner")
        self.fact = self.provider.invoke("inspect_sample", {}, "owner", self.cid)

    def tearDown(self):
        self.provider.db.close()
        self.store.db.close()
        self.temp.cleanup()

    def test_actual_parser_rejects_unowned_sources_and_allows_correction_without_reprepare(
        self,
    ):
        composition = Composition()
        composition.observe(self.fact)
        invalid = composition.invoke(
            {"ui": 'root = Stack([Analysis("other")])', "references": [self.fact["id"]]}
        )
        self.assertEqual(invalid["kind"], "presentation_feedback")
        result = composition.invoke(
            {
                "ui": f'root = Stack([DataTable("{self.fact["id"]}")])',
                "references": [self.fact["id"]],
            }
        )
        self.assertEqual(result["kind"], "openui")
        self.assertTrue(composition.admits(result))
        forged = copy.deepcopy(result)
        forged["payload"]["ui"] = 'root = Stack([Text("Forged")])'
        self.assertFalse(composition.admits(forged))
        self.assertEqual(composition.invoke({})["kind"], "presentation_feedback")

    def test_runtime_composes_chart_and_host_editor_and_replays_without_new_writes(
        self,
    ):
        def run(messages, tools, invoke, active):
            self.assertIn("present_openui", {tool["name"] for tool in tools})
            fact = invoke("inspect_sample", {})
            yield "result", fact
            draft = invoke("prepare_change", {})
            yield "result", draft
            yield (
                "result",
                invoke(
                    "present_openui",
                    {
                        "ui": f'root = Stack([Tabs([Tab("Overview", [Analysis("{fact["id"]}")]), Tab("Review", [DraftEditor("{draft["id"]}")])])])',
                        "references": [fact["id"], draft["id"]],
                    },
                ),
            )

        self.store.start(self.cid, "owner", "turn", "Read and prepare")
        Runtime(self.store, self.provider, run).work(self.cid, "owner", "turn")
        events = self.store.events(self.cid, "owner")
        self.assertEqual(events[-1]["payload"]["status"], "completed")
        composition = next(
            event["payload"]
            for event in events
            if event["type"] == "result" and event["payload"]["kind"] == "openui"
        )
        self.assertEqual(len(composition["payload"]["sources"]), 2)
        self.assertIn(
            composition,
            [
                json.loads(message["content"])
                for message in self.store.messages(self.cid, "owner")
                if message["role"] == "tool"
            ],
        )
        self.assertEqual(
            self.provider.db.execute("SELECT revision FROM demo_resource").fetchone()[
                0
            ],
            0,
        )
        self.assertEqual(
            self.provider.db.execute("SELECT count(*) FROM demo_drafts").fetchone()[0],
            1,
        )

    def test_model_cannot_inject_unissued_composition(self):
        def run(*_):
            yield (
                "result",
                {
                    "version": 1,
                    "id": "fake",
                    "kind": "openui",
                    "role": "context",
                    "payload": {},
                },
            )

        self.store.start(self.cid, "owner", "turn", "Fake layout")
        Runtime(self.store, self.provider, run).work(self.cid, "owner", "turn")
        events = self.store.events(self.cid, "owner")
        self.assertEqual(events[-1]["payload"]["status"], "failed")
        self.assertFalse(any(event["type"] == "result" for event in events))
