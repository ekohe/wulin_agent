import io
import json
import unittest
from unittest.mock import patch

from host.agent import run


def response(delta, finish):
    data = json.dumps(
        {"choices": [{"index": 0, "delta": delta, "finish_reason": finish}]}
    )
    return io.BytesIO(f"data: {data}\n\ndata: [DONE]\n\n".encode())


class AgentBudgetTest(unittest.TestCase):
    def test_final_response_after_full_tool_budget_does_not_fail_the_turn(self):
        requests = []

        def endpoint(request, **kwargs):
            requests.append(json.loads(request.data))
            if len(requests) <= 4:
                return response(
                    {
                        "tool_calls": [
                            {
                                "index": 0,
                                "id": str(len(requests)),
                                "function": {"name": "read", "arguments": "{}"},
                            }
                        ]
                    },
                    "tool_calls",
                )
            return response({"content": "Ready for review."}, "stop")

        with patch("host.agent.urllib.request.urlopen", side_effect=endpoint):
            events = list(
                run(
                    [],
                    [{"name": "read"}],
                    lambda *_: {"id": "result"},
                    lambda: True,
                    endpoint="https://fixture.invalid",
                    model="fixture",
                    key="",
                )
            )
        self.assertEqual([kind for kind, _ in events], ["result"] * 4 + ["text"])
        self.assertNotIn("tools", requests[-1])

    def test_empty_argument_text_invokes_a_tool_without_arguments(self):
        received = []
        replies = iter(
            [
                response(
                    {
                        "tool_calls": [
                            {
                                "index": 0,
                                "id": "call",
                                "function": {"name": "read", "arguments": ""},
                            }
                        ]
                    },
                    "tool_calls",
                ),
                response({"content": "Done."}, "stop"),
            ]
        )

        def invoke(name, arguments):
            received.append(arguments)
            return {"id": "result"}

        def endpoint(*args, **kwargs):
            return next(replies)

        with patch("host.agent.urllib.request.urlopen", side_effect=endpoint):
            list(
                run(
                    [],
                    [{"name": "read"}],
                    invoke,
                    lambda: True,
                    endpoint="https://fixture.invalid",
                    model="fixture",
                    key="",
                )
            )
        self.assertEqual(received, [{}])

    def test_provider_cannot_execute_a_fifth_tool_round(self):
        count = 0

        def invoke(*_):
            nonlocal count
            count += 1
            return {"id": "result"}

        def endpoint(*args, **kwargs):
            return response(
                {
                    "tool_calls": [
                        {
                            "index": 0,
                            "id": "call",
                            "function": {"name": "read", "arguments": "{}"},
                        }
                    ]
                },
                "tool_calls",
            )

        with patch("host.agent.urllib.request.urlopen", side_effect=endpoint):
            with self.assertRaisesRegex(ValueError, "round limit"):
                list(
                    run(
                        [],
                        [{"name": "read"}],
                        invoke,
                        lambda: True,
                        endpoint="https://fixture.invalid",
                        model="fixture",
                        key="",
                    )
                )
        self.assertEqual(count, 4)
