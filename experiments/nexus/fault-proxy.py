"""One-shot transport faults for a disposable loopback development host only."""

import argparse
import http.client
import json
import socket
import threading
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--target", required=True)
    parser.add_argument("--port", type=int, default=3154)
    args = parser.parse_args()
    target = urlsplit(args.target)
    if (
        target.scheme != "http"
        or target.hostname != "127.0.0.1"
        or target.username
        or target.path not in {"", "/"}
        or target.query
        or target.fragment
    ):
        parser.error("Target must be a loopback development origin")
    with urllib.request.urlopen(args.target.rstrip("/") + "/api/config") as response:
        if json.load(response).get("developmentOnly") is not True:
            parser.error("Target is not a disposable development host")
    state = {"lost": None, "drop_ack": True, "fail_validation": True}
    lock = threading.Lock()

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *_):
            pass

        def failure(self, message):
            data = json.dumps({"error": message}).encode()
            self.send_response(503)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def forward(self):
            origin = f"http://127.0.0.1:{args.port}"
            if self.headers.get("Host") != f"127.0.0.1:{args.port}" or self.headers.get(
                "Origin"
            ) not in {None, origin}:
                self.send_error(403)
                return
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 <= length <= 64000:
                self.send_error(413)
                return
            body = self.rfile.read(length) if length else None
            payload = json.loads(body) if body else {}
            path = urlsplit(self.path).path
            turn = self.command == "POST" and path.endswith("/turns")
            with lock:
                if self.command == "GET" and path.endswith("/events") and state["lost"]:
                    self.failure("Synthetic acknowledgement recovery in progress")
                    return
                if (
                    self.command == "POST"
                    and "/drafts/" in path
                    and payload.get("action") == "validate"
                    and state["fail_validation"]
                ):
                    state["fail_validation"] = False
                    self.failure("Synthetic validation request was not delivered")
                    return
            connection = http.client.HTTPConnection(
                target.hostname, target.port, timeout=30
            )
            headers = {
                key: value
                for key, value in self.headers.items()
                if key.lower() not in {"host", "origin", "content-length", "connection"}
            }
            # This trusted test proxy is the browser's same-origin backend. The
            # actual host retains its own Host/Origin checks and no CORS is added.
            if "Origin" in self.headers:
                headers["Origin"] = args.target.rstrip("/")
            try:
                connection.request(self.command, self.path, body=body, headers=headers)
                response = connection.getresponse()
                data = response.read()
                with lock:
                    if turn and state["drop_ack"] and response.status == 202:
                        state["drop_ack"] = False
                        state["lost"] = payload["id"]
                        print(
                            json.dumps({"fault": "lost-turn-ack", "id": payload["id"]}),
                            flush=True,
                        )
                        self.connection.shutdown(socket.SHUT_RDWR)
                        self.connection.close()
                        return
                    if (
                        turn
                        and state["lost"] == payload.get("id")
                        and response.status == 202
                    ):
                        print(
                            json.dumps(
                                {"recovered": "same-turn-id", "id": payload["id"]}
                            ),
                            flush=True,
                        )
                        state["lost"] = None
                self.send_response(response.status)
                for key, value in response.getheaders():
                    if key.lower() not in {
                        "connection",
                        "transfer-encoding",
                        "content-length",
                    }:
                        self.send_header(key, value)
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)
            finally:
                connection.close()

        do_GET = forward
        do_POST = forward

    server = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    print(f"Synthetic fault proxy: http://127.0.0.1:{args.port}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
