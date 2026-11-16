"""Loopback development host. Replace identity/HTTP integration for production."""

import argparse
import importlib
import json
import os
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from . import agent
from .composition import Composition, TOOL_NAME as COMPOSITION_TOOL
from .conversation import Conflict, Conversations
from .references import TOOL, TOOL_NAME, reference_catalog


def reject_constant(_):
    raise ValueError("Invalid JSON number")


def envelope(value):
    if (
        not isinstance(value, dict)
        or set(value) != {"version", "id", "kind", "role", "payload"}
        or type(value["version"]) is not int
        or value["version"] != 1
        or not isinstance(value["id"], str)
        or not value["id"]
        or value["role"] not in {"answer", "context"}
        or not isinstance(value["payload"], dict)
    ):
        raise ValueError("Unsupported result envelope")
    return value


class Runtime:
    def __init__(self, conversations, provider, agent_run=agent.run):
        self.store, self.provider, self.agent_run = conversations, provider, agent_run

    def sync_operations(self, conversation, owner):
        receipts = self.provider.receipts(owner, conversation)
        for receipt in receipts:
            if (
                not isinstance(receipt, dict)
                or set(receipt) != {"version", "id", "action", "sourceId", "result"}
                or type(receipt["version"]) is not int
                or receipt["version"] != 1
                or not isinstance(receipt["id"], str)
                or not receipt["id"]
                or not isinstance(receipt["sourceId"], str)
                or not receipt["sourceId"]
                or receipt["action"] not in {"save", "validate", "commit", "cancel"}
            ):
                raise ValueError("Unsupported host receipt")
            result = envelope(receipt["result"])
            if (
                result["kind"] != "draft"
                or result["role"] != "answer"
                or result["payload"].get("id") != receipt["sourceId"]
            ):
                raise ValueError("Receipt is not bound to the owned draft")
            allowed_states = {
                "save": {"draft"},
                "validate": {"draft", "validated"},
                "commit": {"committed"},
                "cancel": {"cancelled"},
            }
            if (
                result["payload"].get("status") not in allowed_states[receipt["action"]]
                or type(result["payload"].get("revision")) is not int
                or result["payload"]["revision"] < 0
            ):
                raise ValueError("Receipt does not confirm its declared action")
            self.provider.validate(result)
        self.store.record_operations(conversation, owner, receipts)

    def start(self, conversation, owner, turn, text):
        if not self.store.start(conversation, owner, turn, text):
            return
        threading.Thread(
            target=self.work, args=(conversation, owner, turn), daemon=True
        ).start()

    def work(self, conversation, owner, turn):
        try:
            # Only host-declared read/prepare tools reach the model. Commit is
            # deliberately a different, user-initiated HTTP path.
            self.sync_operations(conversation, owner)
            registrations = self.provider.tools(owner, conversation)
            if any(item["effect"] not in {"read", "prepare"} for item in registrations):
                raise ValueError("Agent tools may only read or prepare")
            tools = [item["definition"] for item in registrations]
            if any(tool["name"] in {TOOL_NAME, COMPOSITION_TOOL} for tool in tools):
                raise ValueError("Reserved reference tool name")
            composition = Composition()
            tools.extend([TOOL, composition.tool])
            issued_references = {}

            def invoke(name, arguments):
                if not self.store.active(turn):
                    raise ValueError("Turn ended")
                if name == COMPOSITION_TOOL:
                    return composition.invoke(arguments)
                if name == TOOL_NAME:
                    if arguments:
                        raise ValueError("Reference reads take no arguments")
                    catalog = reference_catalog(
                        self.store.events(conversation, owner),
                        turn,
                        conversation,
                        self.provider.reference_fields,
                    )
                    issued_references[catalog["id"]] = json.dumps(
                        catalog, sort_keys=True, allow_nan=False
                    )
                    return catalog
                result = envelope(
                    self.provider.invoke(name, arguments, owner, conversation)
                )
                self.provider.validate(result)
                composition.observe(result)
                return result

            def active():
                return self.store.active(turn)

            for kind, payload in self.agent_run(
                self.store.messages(conversation, owner), tools, invoke, active
            ):
                if kind not in {"text", "result"}:
                    raise ValueError("Unsupported agent event")
                if kind == "result":
                    envelope(payload)
                    if payload["kind"] in {"openui", "presentation_feedback"}:
                        if not composition.admits(payload):
                            raise ValueError(
                                "Composition was not issued by this host turn"
                            )
                    elif payload["kind"] == "value_references":
                        if issued_references.get(payload["id"]) != json.dumps(
                            payload, sort_keys=True, allow_nan=False
                        ):
                            raise ValueError(
                                "Reference manifest was not issued by this host turn"
                            )
                    else:
                        self.provider.validate(payload)
                if kind == "text" and not isinstance(payload, str):
                    raise ValueError("Text must be a string")
                if not self.store.emit(
                    conversation,
                    turn,
                    kind,
                    payload,
                    payload["id"] if kind == "result" else "text",
                ):
                    return
            self.store.finish(conversation, turn, "completed")
        except Exception:
            # Do not reflect credentials, upstream response bodies or SQL into chat.
            self.store.finish(
                conversation,
                turn,
                "failed",
                "Agent request failed. Check server configuration and retry.",
            )


def handler(runtime, public):
    class Handler(SimpleHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=str(public), **kwargs)

        def log_message(self, *_):
            pass

        def check_origin(self):
            expected = f"127.0.0.1:{self.server.server_port}"
            if self.headers.get("Host") != expected or self.headers.get(
                "Origin"
            ) not in {None, "http://" + expected}:
                raise PermissionError("Use the loopback host origin")

        def json_response(self, status, value):
            data = json.dumps(value, allow_nan=False).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            self.wfile.write(data)

        def api(self):
            try:
                self.check_origin()
                owner = "local-development-user"  # --dev only; never production auth.
                path = urlsplit(self.path)
                route = path.path.strip("/").split("/")
                if self.command == "GET" and path.path == "/api/config":
                    return self.json_response(
                        200,
                        {
                            "developmentOnly": True,
                            "configured": bool(
                                os.getenv("CHAT_COMPLETIONS_URL")
                                and os.getenv("CHAT_MODEL")
                            ),
                        },
                    )
                size = int(self.headers.get("Content-Length", "0"))
                if not 0 <= size <= 64000:
                    raise ValueError("Request too large")
                body = (
                    json.loads(
                        self.rfile.read(size),
                        parse_constant=reject_constant,
                    )
                    if size
                    else {}
                )
                if not isinstance(body, dict):
                    raise ValueError("Expected an object")
                if route == ["api", "conversations"] and self.command == "POST":
                    return self.json_response(201, {"id": runtime.store.create(owner)})
                if len(route) < 4 or route[:2] != ["api", "conversations"]:
                    raise LookupError("Unknown operation")
                conversation, operation = route[2:4]
                with runtime.store.lock:
                    runtime.store.owned(conversation, owner)
                if operation == "events" and len(route) == 4 and self.command == "GET":
                    after = int(parse_qs(path.query).get("after", ["0"])[0])
                    if after < 0:
                        raise ValueError("Invalid cursor")
                    runtime.sync_operations(conversation, owner)
                    return self.json_response(
                        200,
                        {"events": runtime.store.events(conversation, owner, after)},
                    )
                if operation == "turns" and len(route) == 4 and self.command == "POST":
                    runtime.start(conversation, owner, body.get("id"), body.get("text"))
                    return self.json_response(202, {"id": body["id"]})
                if operation == "cancel" and len(route) == 4 and self.command == "POST":
                    turn = body.get("turnId")
                    with runtime.store.lock:
                        row = runtime.store.db.execute(
                            "SELECT conversation FROM turns WHERE id=?", (turn,)
                        ).fetchone()
                        if not row or row[0] != conversation:
                            raise LookupError("Turn not found")
                        runtime.store.finish(conversation, turn, "cancelled")
                    return self.json_response(200, {"cancelled": True})
                if (
                    operation == "drafts"
                    and len(route) == 5
                    and self.command in {"GET", "POST"}
                ):
                    # Host provider must authorize conversation+draft, reload owned
                    # current state, and enforce revisions/expiry/entity conflicts.
                    value = envelope(
                        runtime.provider.draft(
                            owner,
                            conversation,
                            route[4],
                            body if self.command == "POST" else None,
                        )
                    )
                    runtime.provider.validate(value)
                    if (
                        value["kind"] != "draft"
                        or value["role"] != "answer"
                        or value["payload"].get("id") != route[4]
                    ):
                        raise ValueError("Unexpected owned draft response")
                    runtime.sync_operations(conversation, owner)
                    return self.json_response(200, value)
                raise LookupError("Unknown operation")
            except PermissionError:
                self.json_response(
                    403, {"error": "Operation outside the current scope"}
                )
            except LookupError:
                self.json_response(404, {"error": "Resource not found"})
            except Conflict as error:
                self.json_response(409, {"error": str(error)})
            except (ValueError, TypeError):
                self.json_response(
                    422,
                    {
                        "error": "Invalid request or stale draft; reload before continuing"
                    },
                )
            except (BrokenPipeError, ConnectionResetError):
                pass
            except Exception:
                self.json_response(500, {"error": "Host operation failed"})

        def do_GET(self):
            if self.path.startswith("/api/"):
                return self.api()
            try:
                self.check_origin()
                super().do_GET()
            except PermissionError:
                self.json_response(403, {"error": "Use the loopback host origin"})

        def do_POST(self):
            self.api()

    return Handler


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--dev",
        action="store_true",
        help="Explicitly enable loopback development identity",
    )
    parser.add_argument(
        "--provider", required=True, help="Trusted importable host provider module"
    )
    parser.add_argument("--db", default="artifacts/chat.sqlite3")
    parser.add_argument("--port", type=int, default=3150)
    args = parser.parse_args()
    if not args.dev:
        parser.error(
            "This reference server requires --dev. Integrate real identity in the receiving host."
        )
    Path(args.db).parent.mkdir(parents=True, exist_ok=True)
    provider = importlib.import_module(args.provider).Provider(args.db)
    runtime = Runtime(Conversations(args.db), provider)
    server = ThreadingHTTPServer(
        ("127.0.0.1", args.port), handler(runtime, Path("public").resolve())
    )
    print(f"Chat starter (development only): http://127.0.0.1:{args.port}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
