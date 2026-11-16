import copy
import json
import tempfile
import threading
import time
import unittest
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from host import agent
from host.conversation import Conflict, Conversations
from host.server import Runtime, handler
from examples.demo_provider import Provider


class HostTest(unittest.TestCase):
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

    def test_owned_idempotent_turn_and_late_delivery(self):
        self.assertTrue(self.store.start(self.cid, "owner", "turn", "Inspect sample"))
        self.assertFalse(self.store.start(self.cid, "owner", "turn", "Inspect sample"))
        with self.assertRaises(Conflict):
            self.store.start(self.cid, "owner", "turn", "different request")
        with self.assertRaises(LookupError):
            self.store.events(self.cid, "other")
        self.store.finish(self.cid, "turn", "cancelled")
        self.assertFalse(self.store.emit(self.cid, "turn", "text", "late"))
        self.assertEqual(len(self.store.events(self.cid, "owner")), 2)
        self.assertEqual(self.store.events(self.cid, "owner", 1)[0]["seq"], 2)

    def test_restart_explicitly_interrupts_running_turn(self):
        self.store.start(self.cid, "owner", "turn", "Inspect sample")
        self.store.db.close()
        self.store = Conversations(self.path)
        events = self.store.events(self.cid, "owner")
        self.assertEqual(events[-1]["payload"]["status"], "interrupted")
        self.assertFalse(self.store.active("turn"))

    def test_captured_result_identity_is_immutable_and_duplicate_delivery_is_ignored(
        self,
    ):
        self.store.start(self.cid, "owner", "turn", "Inspect sample")
        fact = self.provider.invoke("inspect_sample", {}, "owner", self.cid)
        self.store.emit(self.cid, "turn", "result", fact, fact["id"])
        self.store.emit(self.cid, "turn", "result", copy.deepcopy(fact), fact["id"])
        changed = copy.deepcopy(fact)
        changed["payload"]["title"] = "Rewritten fact"
        with self.assertRaises(ValueError):
            self.store.emit(self.cid, "turn", "result", changed, fact["id"])
        results = [
            event
            for event in self.store.events(self.cid, "owner")
            if event["type"] == "result"
        ]
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]["payload"], fact)

    def test_model_history_preserves_tool_boundary_and_omits_partial_answers(self):
        self.store.start(self.cid, "owner", "first", "Inspect sample")
        fact = self.provider.invoke("inspect_sample", {}, "owner", self.cid)
        self.store.emit(self.cid, "first", "result", fact, fact["id"])
        self.store.emit(self.cid, "first", "text", "Source-backed notes")
        self.store.finish(self.cid, "first", "completed")
        self.store.start(self.cid, "owner", "second", "Another request")
        self.store.emit(self.cid, "second", "text", "Unfinished claim")
        self.store.finish(self.cid, "second", "cancelled")
        self.store.start(self.cid, "owner", "third", "Continue")
        history = self.store.messages(self.cid, "owner")
        tool = next(item for item in history if item["role"] == "tool")
        self.assertEqual(json.loads(tool["content"]), fact)
        self.assertTrue(any(item.get("tool_calls") for item in history))
        self.assertTrue(
            any(item.get("content") == "Source-backed notes" for item in history)
        )
        self.assertNotIn("Unfinished claim", json.dumps(history))
        self.assertEqual(history[-1], {"role": "user", "content": "Continue"})

    def prepare(self):
        return self.provider.invoke("prepare_change", {}, "owner", self.cid)["payload"]

    def test_exact_values_preview_confirmation_and_retry(self):
        draft = self.prepare()
        original = copy.deepcopy(draft)
        values = {**draft["values"], "amount": "90071992547409.96"}
        review = self.provider.draft(
            "owner",
            self.cid,
            draft["id"],
            {"action": "validate", "revision": 0, "values": values},
        )["payload"]

        def resource():
            return self.provider.db.execute("SELECT * FROM demo_resource").fetchone()

        self.assertEqual(resource()["revision"], 0)
        self.assertFalse(review["values"]["enabled"])
        self.assertEqual(review["values"]["threshold"], 0)
        self.assertIsNone(review["values"]["note"])
        with self.assertRaises(ValueError):
            self.provider.draft(
                "owner",
                self.cid,
                draft["id"],
                {"action": "commit", "revision": 1, "values": values},
            )
        with self.assertRaises(Conflict):
            self.provider.draft(
                "owner", self.cid, draft["id"], {"action": "commit", "revision": 0}
            )
        for _ in range(2):
            self.provider.draft(
                "owner", self.cid, draft["id"], {"action": "commit", "revision": 1}
            )
        self.assertEqual(resource()["revision"], 1)
        self.assertEqual(json.loads(resource()["body"])["amount"], "90071992547409.96")
        self.assertEqual(original["values"]["amount"], "90071992547409.93")

    def test_draft_scope_expiry_and_entity_conflict(self):
        first = self.prepare()
        second = self.prepare()
        for owner, cid in [("other", self.cid), ("owner", "other")]:
            with self.assertRaises(LookupError):
                self.provider.draft(owner, cid, first["id"])
        for item in [first, second]:
            self.provider.draft(
                "owner",
                self.cid,
                item["id"],
                {"action": "validate", "revision": 0, "values": item["values"]},
            )
        self.provider.draft(
            "owner", self.cid, first["id"], {"action": "commit", "revision": 1}
        )
        with self.assertRaises(Conflict):
            self.provider.draft(
                "owner", self.cid, second["id"], {"action": "commit", "revision": 1}
            )
        expired = self.prepare()
        expired["expires_at_epoch"] = 0
        with self.provider.db:
            self.provider.db.execute(
                "UPDATE demo_drafts SET body=? WHERE id=?",
                (json.dumps(expired), expired["id"]),
            )
        with self.assertRaises(Conflict):
            self.provider.draft(
                "owner",
                self.cid,
                expired["id"],
                {"action": "validate", "revision": 0, "values": expired["values"]},
            )
        self.assertEqual(
            self.provider.draft("owner", self.cid, expired["id"])["payload"]["status"],
            "expired",
        )

    def test_cancellation_prevents_late_results(self):
        paused = threading.Event()
        release = threading.Event()

        def slow(*_):
            yield ("text", "First part")
            paused.set()
            release.wait(2)
            yield ("text", "Late part")

        runtime = Runtime(self.store, self.provider, slow)
        runtime.start(self.cid, "owner", "turn", "Inspect sample")
        self.assertTrue(paused.wait(2))
        self.store.finish(self.cid, "turn", "cancelled")
        release.set()
        time.sleep(0.05)
        self.assertFalse(
            any(
                event["payload"] == "Late part"
                for event in self.store.events(self.cid, "owner")
            )
        )

    def test_model_cannot_register_a_commit_tool(self):
        self.provider.tools = lambda *_: [
            {"effect": "commit", "definition": {"name": "commit"}}
        ]
        Runtime(self.store, self.provider, lambda *_: iter([])).start(
            self.cid, "owner", "turn", "Inspect sample"
        )
        for _ in range(100):
            if not self.store.active("turn"):
                break
            time.sleep(0.01)
        self.assertEqual(
            self.store.events(self.cid, "owner")[-1]["payload"]["status"], "failed"
        )

    def test_real_http_routes_persist_history_and_reject_foreign_origin(self):
        runtime = Runtime(
            self.store, self.provider, lambda *_: iter([("text", "Hello")])
        )
        server = ThreadingHTTPServer(
            ("127.0.0.1", 0), handler(runtime, Path(self.temp.name))
        )
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        base = f"http://127.0.0.1:{server.server_port}"

        def request(path, body=None, origin=None):
            headers = {"Content-Type": "application/json"}
            if origin:
                headers["Origin"] = origin
            req = urllib.request.Request(
                base + path,
                None if body is None else json.dumps(body).encode(),
                headers,
            )
            with urllib.request.urlopen(req) as response:
                return json.load(response)

        try:
            cid = request("/api/conversations", {})["id"]
            request(
                f"/api/conversations/{cid}/turns", {"id": "http-turn", "text": "Hello"}
            )
            for _ in range(100):
                events = request(f"/api/conversations/{cid}/events")["events"]
                if events[-1]["type"] == "terminal":
                    break
                time.sleep(0.01)
            self.assertEqual(
                [event["type"] for event in events], ["user", "text", "terminal"]
            )
            replay = request(f"/api/conversations/{cid}/events?after=1")["events"]
            self.assertEqual(replay, events[1:])
            with self.assertRaises(urllib.error.HTTPError) as error:
                request("/api/conversations", {}, "https://foreign.invalid")
            self.assertEqual(error.exception.code, 403)
            error.exception.close()
        finally:
            server.shutdown()
            server.server_close()
            thread.join()


class AgentHTTPTest(unittest.TestCase):
    def test_fragmented_tool_call_and_followup_over_loopback_http(self):
        requests = []
        invokes = []

        class Endpoint(BaseHTTPRequestHandler):
            def log_message(self, *_):
                pass

            def do_POST(self):
                requests.append(
                    json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                )
                self.send_response(200)
                self.send_header("Content-Type", "text/event-stream")
                self.end_headers()
                if len(requests) == 1:
                    frames = [
                        {
                            "delta": {
                                "tool_calls": [
                                    {
                                        "index": 0,
                                        "id": "call1",
                                        "function": {
                                            "name": "inspect_sample",
                                            "arguments": "{",
                                        },
                                    }
                                ]
                            }
                        },
                        {
                            "delta": {
                                "tool_calls": [
                                    {"index": 0, "function": {"arguments": "}"}}
                                ]
                            },
                            "finish_reason": "tool_calls",
                        },
                    ]
                else:
                    frames = [
                        {
                            "delta": {"content": "Summary of the sample."},
                            "finish_reason": "stop",
                        }
                    ]
                for frame in frames:
                    self.wfile.write(
                        (
                            "data: "
                            + json.dumps({"choices": [{"index": 0, **frame}]})
                            + "\n\n"
                        ).encode()
                    )
                self.wfile.write(b"data: [DONE]\n\n")

        server = ThreadingHTTPServer(("127.0.0.1", 0), Endpoint)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:

            def invoke(name, args):
                invokes.append((name, args))
                return {
                    "version": 1,
                    "id": "result",
                    "kind": "analysis",
                    "role": "answer",
                    "payload": {"exact": "90071992547409.93"},
                }

            events = list(
                agent.run(
                    [{"role": "user", "content": "Inspect sample"}],
                    [{"name": "inspect_sample", "parameters": {"type": "object"}}],
                    invoke,
                    lambda: True,
                    endpoint=f"http://127.0.0.1:{server.server_port}/chat/completions",
                    model="local-protocol-fixture",
                    key="",
                )
            )
            self.assertEqual(invokes, [("inspect_sample", {})])
            self.assertEqual([item[0] for item in events], ["result", "text"])
            self.assertEqual(requests[1]["messages"][-1]["role"], "tool")
            self.assertIn("90071992547409.93", requests[1]["messages"][-1]["content"])
        finally:
            server.shutdown()
            server.server_close()
            thread.join()


class RecoveryContractTest(unittest.TestCase):
    setUp = HostTest.setUp
    tearDown = HostTest.tearDown
    prepare = HostTest.prepare

    # These tests reuse only the synthetic store/provider setup, not model routing.
    def test_prepare_patch_and_full_form_inputs_have_distinct_contracts(self):
        schema = self.provider.tools("owner", self.cid)[1]["definition"]["parameters"][
            "properties"
        ]["values"]
        self.assertNotIn("required", schema)
        self.assertEqual(schema["properties"]["note"]["type"], ["string", "null"])
        required_only = {
            key: self.provider.fixture["values"][key]
            for key in self.provider.schema["required"]
        }
        result = self.provider.invoke(
            "prepare_change", {"values": required_only}, "owner", self.cid
        )
        self.assertIsNone(result["payload"]["values"]["note"])
        patch = self.provider.invoke(
            "prepare_change",
            {"values": {"amount": "90071992547409.96"}},
            "owner",
            self.cid,
        )
        self.assertEqual(patch["payload"]["values"]["amount"], "90071992547409.96")
        self.assertEqual(patch["payload"]["values"]["threshold"], 0)
        self.assertIs(patch["payload"]["values"]["enabled"], False)
        with self.assertRaises(ValueError):
            self.provider.invoke(
                "prepare_change", {"values": {"undeclared": 1}}, "owner", self.cid
            )
        saved = self.provider.draft(
            "owner",
            self.cid,
            result["payload"]["id"],
            {"action": "validate", "revision": 0, "values": required_only},
        )
        self.assertEqual(saved["payload"]["status"], "validated")
        self.assertIsNone(saved["payload"]["values"]["note"])
        self.assertIn(
            "amount", self.provider.errors({**required_only, "amount": "1.234"})
        )

    def test_reading_a_draft_prepared_in_the_same_turn_completes(self):
        def run(messages, tools, invoke, active):
            draft = invoke("prepare_change", {})
            yield ("result", draft)
            read = invoke("read_current_draft", {"draft_id": draft["payload"]["id"]})
            yield ("result", read)

        self.store.start(self.cid, "owner", "turn", "Prepare and check")
        Runtime(self.store, self.provider, run).work(self.cid, "owner", "turn")
        events = self.store.events(self.cid, "owner")
        self.assertEqual(events[-1]["payload"]["status"], "completed")
        captured, read = [e["payload"] for e in events if e["type"] == "result"]
        self.assertEqual((captured["role"], read["role"]), ("answer", "context"))
        self.assertEqual(read["payload"]["id"], captured["payload"]["id"])

    def test_decimal_fields_accept_ascii_digits_only(self):
        values = {**self.provider.fixture["values"], "amount": "١٢.٥"}
        self.assertIn("amount", self.provider.errors(values))
        self.assertEqual(self.provider.errors({**values, "amount": "12.5"}), {})

    def test_unsafe_numbers_are_rejected_before_float_conversion(self):
        with self.assertRaises(ValueError):
            self.provider.invoke(
                "prepare_change", {"values": {"threshold": 10**400}}, "owner", self.cid
            )

    def test_receipts_survive_lost_response_and_do_not_rewrite_terminal_turn(self):
        draft = self.prepare()
        captured = self.provider.wrap(copy.deepcopy(draft))
        self.store.start(self.cid, "owner", "captured", "Prepare a draft")
        self.store.emit(self.cid, "captured", "result", captured, captured["id"])
        self.store.finish(self.cid, "captured", "completed")
        before = self.store.events(self.cid, "owner")
        review = self.provider.draft(
            "owner",
            self.cid,
            draft["id"],
            {"action": "validate", "revision": 0, "values": draft["values"]},
        )
        for _ in range(2):
            self.provider.draft(
                "owner",
                self.cid,
                draft["id"],
                {"action": "commit", "revision": review["payload"]["revision"]},
            )
        # Simulate a crash/lost HTTP response before the conversation sync.
        self.store.db.close()
        self.store = Conversations(self.path)
        runtime = Runtime(self.store, self.provider)
        runtime.sync_operations(self.cid, "owner")
        runtime.sync_operations(self.cid, "owner")
        events = self.store.events(self.cid, "owner")
        self.assertEqual(events[: len(before)], before)
        operations = [event for event in events if event["type"] == "operation"]
        self.assertEqual(len(operations), 2)
        self.assertTrue(
            all(
                event["version"] == 2 and event["turnId"] is None
                for event in operations
            )
        )
        self.assertEqual(
            operations[-1]["payload"]["result"]["payload"]["status"], "committed"
        )
        history = self.store.messages(self.cid, "owner")
        tools = [
            json.loads(item["content"]) for item in history if item["role"] == "tool"
        ]
        self.assertEqual(tools[0]["payload"]["status"], "draft")
        self.assertEqual(tools[-1]["result"]["payload"]["status"], "committed")
        self.assertEqual(
            self.provider.db.execute("SELECT revision FROM demo_resource").fetchone()[
                0
            ],
            1,
        )
        self.assertEqual(self.provider.receipts("someone-else", self.cid), [])
        read = self.provider.invoke(
            "read_current_draft", {"draft_id": draft["id"]}, "owner", self.cid
        )
        self.assertEqual(read["payload"]["status"], "committed")
        self.assertEqual(
            self.provider.db.execute("SELECT COUNT(*) FROM demo_drafts").fetchone()[0],
            1,
        )

    def test_operation_identity_cannot_change_and_scope_is_owned(self):
        draft = self.prepare()
        self.provider.draft(
            "owner", self.cid, draft["id"], {"action": "cancel", "revision": 0}
        )
        receipts = self.provider.receipts("owner", self.cid)
        self.store.record_operations(self.cid, "owner", receipts)
        changed = copy.deepcopy(receipts)
        changed[0]["action"] = "commit"
        with self.assertRaises(ValueError):
            self.store.record_operations(self.cid, "owner", changed)
        with self.assertRaises(LookupError):
            self.store.record_operations(self.cid, "other", receipts)
        self.assertEqual(len(self.store.events(self.cid, "owner")), 1)
        changed = copy.deepcopy(receipts)
        changed[0]["result"]["payload"]["values"]["enabled"] = 0
        with self.assertRaises(ValueError):
            self.store.record_operations(self.cid, "owner", changed)

    def test_atomic_receipt_and_commit_rollback_when_journal_fails(self):
        draft = self.prepare()
        review = self.provider.draft(
            "owner",
            self.cid,
            draft["id"],
            {"action": "validate", "revision": 0, "values": draft["values"]},
        )["payload"]
        with self.provider.db:
            self.provider.db.execute(
                "CREATE TRIGGER fail_commit_receipt BEFORE INSERT ON demo_receipts WHEN json_extract(NEW.body,'$.action')='commit' BEGIN SELECT RAISE(ABORT,'journal unavailable'); END"
            )
        import sqlite3

        with self.assertRaises(sqlite3.IntegrityError):
            self.provider.draft(
                "owner",
                self.cid,
                draft["id"],
                {"action": "commit", "revision": review["revision"]},
            )
        self.assertEqual(
            self.provider.db.execute("SELECT revision FROM demo_resource").fetchone()[
                0
            ],
            0,
        )
        self.assertEqual(
            self.provider.draft("owner", self.cid, draft["id"])["payload"]["status"],
            "validated",
        )

    def test_changed_entity_closes_the_stale_draft_on_owned_reload(self):
        first = self.prepare()
        second = self.prepare()
        self.provider.draft(
            "owner",
            self.cid,
            first["id"],
            {"action": "validate", "revision": 0, "values": first["values"]},
        )
        self.provider.draft(
            "owner", self.cid, first["id"], {"action": "commit", "revision": 1}
        )
        current = self.provider.draft("owner", self.cid, second["id"])["payload"]
        self.assertEqual(current["status"], "expired")
        with self.assertRaises(Conflict):
            self.provider.draft(
                "owner",
                self.cid,
                second["id"],
                {"action": "validate", "revision": 0, "values": second["values"]},
            )
