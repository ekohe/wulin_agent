"""Opt-in real-model HTTP acceptance against a disposable development chat only."""

import argparse
import json
import re
import time
import urllib.request
import uuid
from pathlib import Path
from urllib.parse import urlsplit


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", required=True)
    parser.add_argument(
        "--conversation", help="Use an existing owned disposable conversation"
    )
    parser.add_argument("--scenario", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--allow-model-calls", action="store_true")
    parser.add_argument("--confirm-synthetic-write", action="store_true")
    parser.add_argument(
        "--review-only",
        action="store_true",
        help="Stop after inspecting the prepared form; never validate or commit",
    )
    args = parser.parse_args()
    url = urlsplit(args.url)
    if (
        url.scheme != "http"
        or url.hostname != "127.0.0.1"
        or url.path not in {"", "/"}
        or url.query
        or url.fragment
        or url.username
    ):
        parser.error("Use an explicit loopback development origin")
    if not args.allow_model_calls or (
        not args.review_only and not args.confirm_synthetic_write
    ):
        parser.error(
            "Explicit model-call opt-in is required; committing also needs synthetic-confirmation opt-in"
        )
    if args.output.exists():
        parser.error("Choose a new evidence output file")
    scenario = json.loads(args.scenario.read_text())
    if scenario.get("version") != 1:
        parser.error("Unsupported scenario version")
    base = args.url.rstrip("/")

    def api(path, body=None):
        request = urllib.request.Request(
            base + path,
            None if body is None else json.dumps(body, allow_nan=False).encode(),
            {"Content-Type": "application/json"},
        )
        with urllib.request.urlopen(request, timeout=10) as response:
            return json.load(response)

    config = api("/api/config")
    assert config.get("developmentOnly") is True and config.get("configured") is True
    cid = args.conversation or api("/api/conversations", {})["id"]
    report = {"conversationId": cid, "passed": False, "events": []}
    try:

        def turn(prompt):
            key = str(uuid.uuid4())
            api(f"/api/conversations/{cid}/turns", {"id": key, "text": prompt})
            deadline = time.monotonic() + 120
            while time.monotonic() < deadline:
                events = api(f"/api/conversations/{cid}/events")["events"]
                report["events"] = events
                rows = [event for event in events if event["turnId"] == key]
                if rows and rows[-1]["type"] == "terminal":
                    assert rows[-1]["payload"]["status"] == "completed", rows[-1][
                        "payload"
                    ]
                    return rows
                time.sleep(0.2)
            raise TimeoutError("Real model turn did not terminate")

        first = turn(scenario["initial_prompt"])
        results = [event["payload"] for event in first if event["type"] == "result"]
        assert set(scenario["required_kinds"]) <= {item["kind"] for item in results}
        if scenario.get("require_composition"):
            layouts = [item for item in results if item["kind"] == "openui"]
            assert len(layouts) == 1, layouts
            sources = layouts[0]["payload"]["sources"]
            facts = {
                item["id"]: item["payload"]
                for item in results
                if item["role"] == "answer"
            }
            assert sources and all(
                key in facts and facts[key] == value for key, value in sources.items()
            )
            report["composition"] = layouts[0]["payload"]
        captured = next(item for item in results if item["kind"] == "draft")
        path = f"/api/conversations/{cid}/drafts/" + captured["payload"]["id"]
        current = api(path)["payload"]
        if args.review_only:
            assert current["status"] == "draft"
            events = api(f"/api/conversations/{cid}/events")["events"]
            assert not any(
                event["type"] == "operation"
                and event["payload"]["action"] in {"commit", "cancel"}
                for event in events
            )
            report.update(
                passed=True,
                resultKinds=[item["kind"] for item in results],
                draftStatus=current["status"],
                events=events,
            )
            print(
                json.dumps(
                    {key: value for key, value in report.items() if key != "events"},
                    indent=2,
                )
            )
            return
        values = {**current["values"], **scenario["draft_patch"]}
        review = api(
            path,
            {"action": "validate", "revision": current["revision"], "values": values},
        )["payload"]
        assert review["status"] == "validated"
        assert set(review["values"]) == set(values)
        assert all(
            type(review["values"][key]) is type(value)
            and review["values"][key] == value
            for key, value in values.items()
        )
        committed = api(path, {"action": "commit", "revision": review["revision"]})[
            "payload"
        ]
        assert committed["status"] == "committed"
        assert (
            api(path, {"action": "commit", "revision": review["revision"]})["payload"]
            == committed
        )
        second = turn(scenario["followup_prompt"])
        text = "".join(event["payload"] for event in second if event["type"] == "text")
        assert all(
            value.lower() in text.replace(",", "").lower()
            for value in scenario.get("followup_contains", [])
        ), text
        if scenario.get("followup_any"):
            assert any(value in text.lower() for value in scenario["followup_any"]), (
                text
            )
        assert not any(
            event["type"] == "result"
            and event["payload"]["kind"] in scenario["followup_forbidden_kinds"]
            and not (
                event["payload"]["kind"] == "draft"
                and event["payload"]["payload"]["id"] == captured["payload"]["id"]
            )
            for event in second
        )
        events = api(f"/api/conversations/{cid}/events")["events"]
        reference_check = scenario.get("followup_reference")
        if reference_check:
            manifests = [
                event["payload"]
                for event in second
                if event["type"] == "result"
                and event["payload"]["kind"] == "value_references"
            ]
            references = {
                ref["id"]: ref
                for manifest in manifests
                for ref in manifest["payload"]["references"]
            }
            used = re.findall(r"\[\[value:([a-zA-Z0-9_-]{1,80})\]\]", text)
            assert used and all(key in references for key in used), text
            confirmed = [
                references[key]
                for key in used
                if all(
                    references[key].get(field) == reference_check[field]
                    for field in ("path", "format", "value")
                )
            ]
            assert confirmed, text
            for reference in confirmed:
                source = next(
                    event
                    for event in events
                    if event["seq"] == reference["source"]["seq"]
                )
                assert source["type"] == reference_check["source_event_type"]
                assert (
                    reference_check["source_context_contains"] in reference["context"]
                )
                assert (
                    source["payload"]["result"]["id"] == reference["source"]["resultId"]
                )
                from_value = source["payload"]["result"]["payload"]
                for token in reference["path"][1:].split("/"):
                    from_value = from_value[token.replace("~1", "/").replace("~0", "~")]
                assert from_value == reference["value"]
                assert reference["value"] not in text.replace(",", "")
                assert "`[[value:" + reference["id"] + "]]`" not in text
            report["trustedReferences"] = confirmed
        receipts = [
            event["payload"]
            for event in events
            if event["type"] == "operation" and event["payload"]["action"] == "commit"
        ]
        assert (
            len(receipts) == 1
            and receipts[0]["result"]["payload"]["status"] == "committed"
        )
        assert captured["payload"]["status"] == "draft"
        assert api(f"/api/conversations/{cid}/events?after=2")["events"] == events[2:]
        report.update(
            passed=True,
            resultKinds=[item["kind"] for item in results],
            savedValues=committed["values"],
            followup=text,
            events=events,
        )
    except Exception as error:
        report["failureType"] = type(error).__name__
        raise
    finally:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(report, indent=2) + "\n")
    print(
        json.dumps(
            {key: value for key, value in report.items() if key != "events"}, indent=2
        )
    )


if __name__ == "__main__":
    main()
