"""python3 -m unittest discover infra/monitoring/usage"""

import base64
import json
import unittest
from unittest import mock

import collect


MODAL_SUMMARY = {
    "metered_cost": "3.00",
    "billed_cost": "0E-8",
    "metered_cost_breakdown": {"llm_tokens": "0.50", "deployed_apps": "2.50"},
}


def message(id, time, cost):
    data = json.dumps({"costAmount": cost, "budgetAmount": 10, "currencyCode": "EUR"})
    return {
        "ackId": f"ack-{id}",
        "message": {
            "messageId": id,
            "publishTime": time,
            "data": base64.b64encode(data.encode()).decode(),
        },
    }


class Collect(unittest.TestCase):
    def test_google_keeps_the_newest_message(self):
        state, old = collect.latest_budget(
            [message("b", "2026-12-26T10:00:00Z", 2), message("a", "2026-12-26T04:00:00Z", 1)]
        )
        self.assertEqual((state["costAmount"], old), (2, ["ack-a"]))
        self.assertEqual(collect.latest_budget([]), (None, []))

    def test_neon_is_a_share_of_the_free_plan(self):
        def call(url, token):
            self.assertEqual(token, "k")
            if url.endswith("/branches"):
                return {"branches": [{"logical_size": 4e8}, {"logical_size": 1e8}, {}]}
            return {"project": {"compute_time_seconds": 180000, "data_transfer_bytes": 1e9}}

        keys = json.dumps({"kuma": {"project_id": "p", "key": "k"}})
        with mock.patch.object(collect, "call", call), mock.patch.dict("os.environ", NEON_KEYS=keys):
            shares = {labels["resource"]: value for _, labels, value in collect.neon()}
        self.assertEqual(shares, {"compute": 0.5, "transfer": 0.2, "storage": 0.5})

    def test_modal(self):
        points = collect.read_modal(MODAL_SUMMARY)
        self.assertEqual([value for *_, value in points], [0, 3, 0.5, 0.1])

    def test_modal_adds_up_the_days_of_an_app(self):
        rows = [("kuma", "0.25"), ("hawkeye-agent", "0.10"), ("kuma", "0.50")]
        points = collect.read_modal_apps([{"description": app, "cost": cost} for app, cost in rows])
        self.assertEqual(
            {labels["name"]: value for _, labels, value in points},
            {"kuma": 0.75, "hawkeye-agent": 0.1},
        )

    def test_modal_keeps_its_total_without_the_report(self):
        def ask(command, *_):
            if command == "report":
                raise RuntimeError("only on the Team plan")
            return MODAL_SUMMARY

        with mock.patch.object(collect, "ask_modal", ask):
            self.assertEqual(collect.modal(), collect.read_modal(MODAL_SUMMARY))

    def test_one_failure_does_not_stop_the_others(self):
        sent = []
        with (
            mock.patch.object(collect, "google", side_effect=RuntimeError("down")),
            mock.patch.object(collect, "neon", return_value=[collect.used("neon", "a", "compute", 1, 2)]),
            mock.patch.object(collect, "send", sent.extend),
            mock.patch.dict("os.environ", {"NEON_KEYS": "{}"}, clear=True),
        ):
            self.assertEqual(collect.main(), 1)
        self.assertEqual(len(sent), 1)


if __name__ == "__main__":
    unittest.main()
