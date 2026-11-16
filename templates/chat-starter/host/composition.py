"""Host-owned OpenUI composition of immutable results, without write authority."""

import json
import subprocess
import uuid
from pathlib import Path

TOOL_NAME = "present_openui"


class Composition:
    def __init__(self, root=None):
        self.root = root or Path(__file__).resolve().parents[1] / "artifacts/openui"
        self.manifest = json.loads((self.root / "manifest.json").read_text())
        self.sources = {}
        self.issued = {}
        self.attempts = 0
        self.completed = False
        self.tool = {
            "name": TOOL_NAME,
            "description": (
                "Compose the final visible response from trusted result sources. The host holds their display until composition ends. "
                "Use result envelope IDs as source references; select every source you want to display. "
                "Prepare once; do not rerun reads or prepare drafts to repair a layout. "
                "At most two composition attempts are allowed. Original results remain available on failure.\n"
                + (self.root / "prompt.txt").read_text()
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "ui": {"type": "string"},
                    "references": {
                        "type": "array",
                        "items": {"type": "string"},
                        "minItems": 1,
                        "maxItems": 8,
                        "uniqueItems": True,
                    },
                },
                "required": ["ui", "references"],
                "additionalProperties": False,
            },
        }

    def observe(self, envelope):
        # Capability comes from validated host results, never model-authored props.
        if envelope["role"] == "answer" and envelope["kind"] in {"analysis", "draft"}:
            self.sources[envelope["id"]] = json.loads(json.dumps(envelope["payload"]))

    def invoke(self, arguments):
        self.attempts += 1
        try:
            if self.completed or self.attempts > 2:
                raise ValueError(
                    "Composition budget exhausted; use the original results."
                )
            refs = arguments.get("references")
            ui = arguments.get("ui")
            if (
                set(arguments) != {"ui", "references"}
                or not isinstance(ui, str)
                or len(ui) > 16000
                or not isinstance(refs, list)
                or not 1 <= len(refs) <= 8
                or any(
                    not isinstance(ref, str) or ref not in self.sources for ref in refs
                )
                or len(set(refs)) != len(refs)
            ):
                raise ValueError(
                    "Select known result IDs and a bounded OpenUI program."
                )
            sources = {ref: self.sources[ref] for ref in refs}
            process = subprocess.run(
                ["node", "--max-old-space-size=96", str(self.root / "validator.cjs")],
                input=json.dumps(
                    {
                        "ui": ui,
                        "sources": sources,
                    },
                    allow_nan=False,
                ),
                text=True,
                capture_output=True,
                timeout=5,
                check=True,
            )
            inspection = json.loads(process.stdout)
            if not inspection["valid"]:
                return self.issue(
                    "presentation_feedback", {"errors": inspection["errors"]}
                )
            self.completed = True
            return self.issue(
                "openui",
                {
                    "display": "openui",
                    "version": 1,
                    "library": self.manifest["library"],
                    "runtime_version": self.manifest["runtime_version"],
                    "ui": ui,
                    "sources": sources,
                },
            )
        except (ValueError, OSError, subprocess.SubprocessError):
            return self.issue(
                "presentation_feedback",
                {
                    "errors": [
                        "Layout unavailable or invalid. Use the original results, or correct the layout without preparing again."
                    ]
                },
            )

    def issue(self, kind, payload):
        result = {
            "version": 1,
            "id": str(uuid.uuid4()),
            "kind": kind,
            "role": "context",
            "payload": payload,
        }
        self.issued[result["id"]] = json.dumps(result, sort_keys=True, allow_nan=False)
        return result

    def admits(self, envelope):
        return self.issued.get(envelope["id"]) == json.dumps(
            envelope, sort_keys=True, allow_nan=False
        )
