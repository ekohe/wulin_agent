"""Host-owned durable delivery. Independent of any UI protocol or business tool."""

import json
import sqlite3
import threading
import uuid


class Conflict(ValueError):
    pass


class Conversations:
    def __init__(self, path):
        self.lock = threading.RLock()
        self.db = sqlite3.connect(path, check_same_thread=False)
        self.db.row_factory = sqlite3.Row
        self.db.executescript("""
            CREATE TABLE IF NOT EXISTS conversations (id TEXT PRIMARY KEY, owner TEXT);
            CREATE TABLE IF NOT EXISTS turns (
                id TEXT PRIMARY KEY, conversation TEXT, input TEXT, status TEXT);
            CREATE TABLE IF NOT EXISTS events (
                conversation TEXT, seq INTEGER, body TEXT, PRIMARY KEY(conversation, seq));
            CREATE TABLE IF NOT EXISTS operations (
                conversation TEXT, id TEXT, body TEXT, PRIMARY KEY(conversation, id));
        """)
        # Process-local workers cannot survive a restart. Preserve their history,
        # terminate explicitly, and let the user send a new turn.
        with self.lock:
            for row in self.db.execute(
                "SELECT * FROM turns WHERE status='running'"
            ).fetchall():
                self.finish(row["conversation"], row["id"], "interrupted")

    def owned(self, conversation, owner):
        row = self.db.execute(
            "SELECT owner FROM conversations WHERE id=?", (conversation,)
        ).fetchone()
        if not row or row["owner"] != owner:
            raise LookupError("Conversation not found")

    def create(self, owner):
        with self.lock, self.db:
            key = str(uuid.uuid4())
            self.db.execute("INSERT INTO conversations VALUES (?,?)", (key, owner))
            return key

    def _append(self, conversation, turn, kind, payload, part):
        state = self.db.execute(
            "SELECT status FROM turns WHERE id=? AND conversation=?",
            (turn, conversation),
        ).fetchone()
        if not state or state["status"] != "running":
            return False
        if kind == "result":
            for row in self.db.execute(
                "SELECT body FROM events WHERE conversation=?", (conversation,)
            ):
                event = json.loads(row[0])
                if (
                    event["turnId"] == turn
                    and event["type"] == "result"
                    and event["partId"] == part
                ):
                    if json.dumps(
                        event["payload"], sort_keys=True, allow_nan=False
                    ) != json.dumps(payload, sort_keys=True, allow_nan=False):
                        raise ValueError("Captured result identity is immutable")
                    return True
        return self._append_event(conversation, turn, kind, payload, part)

    def _append_event(self, conversation, turn, kind, payload, part):
        seq = self.db.execute(
            "SELECT COALESCE(MAX(seq),0)+1 FROM events WHERE conversation=?",
            (conversation,),
        ).fetchone()[0]
        event = dict(
            version=2,
            conversationId=conversation,
            turnId=turn,
            partId=part,
            seq=seq,
            type=kind,
            payload=payload,
        )
        self.db.execute(
            "INSERT INTO events VALUES (?,?,?)",
            (conversation, seq, json.dumps(event, allow_nan=False)),
        )
        return True

    def emit(self, conversation, turn, kind, payload, part="text"):
        with self.lock, self.db:
            return self._append(conversation, turn, kind, payload, part)

    def start(self, conversation, owner, turn, text):
        if not isinstance(turn, str) or not 1 <= len(turn) <= 80:
            raise ValueError("A bounded client turn ID is required")
        if not isinstance(text, str) or not text.strip() or len(text) > 16000:
            raise ValueError("Enter 1–16000 characters")
        with self.lock, self.db:
            self.owned(conversation, owner)
            old = self.db.execute("SELECT * FROM turns WHERE id=?", (turn,)).fetchone()
            if old:
                if old["conversation"] != conversation or old["input"] != text:
                    raise Conflict("Turn ID already used for a different request")
                return False
            if self.db.execute(
                "SELECT 1 FROM turns WHERE conversation=? AND status='running'",
                (conversation,),
            ).fetchone():
                raise Conflict("Finish or cancel the active turn first")
            self.db.execute(
                "INSERT INTO turns VALUES (?,?,?,?)",
                (turn, conversation, text, "running"),
            )
            self._append(conversation, turn, "user", text, "input")
            return True

    def finish(self, conversation, turn, status, message=None):
        with self.lock, self.db:
            if self._append(
                conversation,
                turn,
                "terminal",
                {"status": status, "message": message},
                "status",
            ):
                self.db.execute("UPDATE turns SET status=? WHERE id=?", (status, turn))

    def active(self, turn):
        with self.lock:
            row = self.db.execute(
                "SELECT status FROM turns WHERE id=?", (turn,)
            ).fetchone()
            return bool(row and row["status"] == "running")

    def events(self, conversation, owner, after=0):
        with self.lock:
            self.owned(conversation, owner)
            return [
                json.loads(row[0])
                for row in self.db.execute(
                    "SELECT body FROM events WHERE conversation=? AND seq>? ORDER BY seq",
                    (conversation, after),
                )
            ]

    def record_operations(self, conversation, owner, receipts):
        # The provider journal commits with the business action. Synchronization
        # is replayable across crashes and never reopens a terminal model turn.
        with self.lock, self.db:
            self.owned(conversation, owner)
            for receipt in receipts:
                row = self.db.execute(
                    "SELECT body FROM operations WHERE conversation=? AND id=?",
                    (conversation, receipt["id"]),
                ).fetchone()
                if row:
                    if json.dumps(
                        json.loads(row[0]), sort_keys=True, allow_nan=False
                    ) != json.dumps(receipt, sort_keys=True, allow_nan=False):
                        raise ValueError("Operation receipt identity is immutable")
                    continue
                raw = json.dumps(receipt, allow_nan=False)
                self.db.execute(
                    "INSERT INTO operations VALUES (?,?,?)",
                    (conversation, receipt["id"], raw),
                )
                self._append_event(
                    conversation, None, "operation", receipt, receipt["id"]
                )

    def messages(self, conversation, owner):
        # Reconstruct completed context with native tool boundaries. Partial
        # output stays in the UI history, not in the next model answer context.
        events = self.events(conversation, owner)
        statuses = {
            event["turnId"]: event["payload"]["status"]
            for event in events
            if event["type"] == "terminal"
        }
        messages = []
        for event in events:
            status = statuses.get(event["turnId"])
            if event["type"] == "operation":
                messages.extend(self.tool_context(event, "host_operation_receipt"))
            elif event["type"] == "user":
                messages.append({"role": "user", "content": event["payload"]})
                if status in {"cancelled", "failed", "interrupted"}:
                    messages.append(
                        {
                            "role": "assistant",
                            "content": f"This turn ended {status}; partial output is not a completed answer.",
                        }
                    )
            elif status == "completed" and event["type"] == "text":
                if (
                    messages
                    and messages[-1]["role"] == "assistant"
                    and "tool_calls" not in messages[-1]
                ):
                    messages[-1]["content"] += event["payload"]
                else:
                    messages.append({"role": "assistant", "content": event["payload"]})
            elif status == "completed" and event["type"] == "result":
                messages.extend(self.tool_context(event, "captured_result"))
        return messages

    @staticmethod
    def tool_context(event, name):
        call_id = f"captured_{event['seq']}"
        return [
            {
                "role": "assistant",
                "content": None,
                "tool_calls": [
                    {
                        "id": call_id,
                        "type": "function",
                        "function": {"name": name, "arguments": "{}"},
                    }
                ],
            },
            {
                "role": "tool",
                "tool_call_id": call_id,
                "content": json.dumps(event["payload"], allow_nan=False),
            },
        ]
