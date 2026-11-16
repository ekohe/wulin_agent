"""Explicit browser-only protocol fixture; no language understanding is claimed.

Run from the template directory: python3 -m tests.preview
Sends chart + prepared draft for each request, then supporting text. It is never
loaded by the normal server or selected by matching prompt/business keywords.
"""

import json
import os
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from host.conversation import Conversations
from host.server import Runtime, handler
from examples.demo_provider import Provider


class ModelFixture(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.end_headers()
        if body["messages"][-1]["role"] == "tool":
            chunks = [
                {
                    "delta": {
                        "content": "Review the captured sample quantities and edit the draft before confirming. No business record has been changed."
                    },
                    "finish_reason": "stop",
                }
            ]
        else:
            chunks = [
                {
                    "delta": {
                        "tool_calls": [
                            {
                                "index": 0,
                                "id": "read",
                                "function": {
                                    "name": "inspect_sample",
                                    "arguments": "{}",
                                },
                            },
                            {
                                "index": 1,
                                "id": "prepare",
                                "function": {
                                    "name": "prepare_change",
                                    "arguments": "{}",
                                },
                            },
                        ]
                    },
                    "finish_reason": "tool_calls",
                }
            ]
        for chunk in chunks:
            self.wfile.write(
                (
                    "data: " + json.dumps({"choices": [{"index": 0, **chunk}]}) + "\n\n"
                ).encode()
            )
        self.wfile.write(b"data: [DONE]\n\n")


def main():
    upstream = ThreadingHTTPServer(("127.0.0.1", 0), ModelFixture)
    threading.Thread(target=upstream.serve_forever, daemon=True).start()
    os.environ["CHAT_COMPLETIONS_URL"] = (
        f"http://127.0.0.1:{upstream.server_port}/chat/completions"
    )
    os.environ["CHAT_MODEL"] = "synthetic-protocol-fixture"
    # Never forward an inherited real credential to the loopback fixture.
    os.environ.pop("CHAT_API_KEY", None)
    Path("artifacts").mkdir(exist_ok=True)
    path = "artifacts/preview.sqlite3"
    runtime = Runtime(Conversations(path), Provider(path))
    server = ThreadingHTTPServer(
        ("127.0.0.1", 3150), handler(runtime, Path("public").resolve())
    )
    print("Synthetic protocol preview only: http://127.0.0.1:3150", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
