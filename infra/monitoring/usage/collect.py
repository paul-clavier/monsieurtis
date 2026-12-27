"""Reads what the providers bill, and how much of their free plans is used, and
sends it to Grafana. A provider that fails doesn't stop the others, but fails the
job, which sends an email."""

import base64
import json
import os
import subprocess
import sys
import time
import urllib.request

# What is free each month. Past it, Neon stops the database, and Modal bills.
NEON_FREE = {  # per project: https://neon.com/docs/introduction/plans
    "compute": 100 * 3600,  # seconds of one compute unit
    "transfer": 5e9,  # bytes
    "storage": 1e9,  # bytes
}
MODAL_FREE = 30  # dollars, Starter plan: https://modal.com/pricing


def call(url, token=None, body=None, headers=None):
    headers = dict(headers or {})
    if token:
        headers["Authorization"] = f"Bearer {token}"
    if body is not None:
        body = json.dumps(body).encode()
        headers["Content-Type"] = "application/json"
    request = urllib.request.Request(url, body, headers)
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.loads(response.read() or "{}")


def cost(provider, amount, currency, kind):
    labels = {"provider": provider, "currency": currency, "kind": kind}
    return "provider_cost", labels, float(amount)


def used(provider, name, resource, amount, free):
    labels = {"provider": provider, "name": name, "resource": resource}
    return "provider_free_used", labels, float(amount) / free


# ─── Google ──────────────────────────────────────────────────────────────────
def latest_budget(messages):
    """The newest state of the budget, and the older messages, to forget."""
    messages = sorted(messages, key=lambda m: m["message"]["publishTime"])
    if not messages:
        return None, []
    state = json.loads(base64.b64decode(messages[-1]["message"]["data"]))
    return state, [m["ackId"] for m in messages[:-1]]


def google():
    """Google has no API for costs: its budget publishes the total of the month,
    several times a day. The newest message is left there, for the next run."""
    token = call(
        "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token",
        headers={"Metadata-Flavor": "Google"},
    )["access_token"]
    subscription = f"https://pubsub.googleapis.com/v1/{os.environ['BUDGET_SUBSCRIPTION']}"

    found = {}
    # One call may not give them all.
    for _ in range(5):
        answer = call(f"{subscription}:pull", token, {"maxMessages": 100})
        for message in answer.get("receivedMessages", []):
            found[message["message"]["messageId"]] = message
        if not answer.get("receivedMessages"):
            break

    state, old = latest_budget(found.values())
    if state is None:
        raise RuntimeError("the budget has published nothing yet")
    if old:
        call(f"{subscription}:acknowledge", token, {"ackIds": old})
    currency = state["currencyCode"]
    return [
        cost("google", state["costAmount"], currency, "billed"),
        cost("google", state["budgetAmount"], currency, "budget"),
    ]


# ─── Neon ────────────────────────────────────────────────────────────────────
def neon():
    """Its bill isn't in its API, but the free plan has none: what is over is
    stopped. None of these calls wakes a database."""
    points = []
    for name, access in json.loads(os.environ["NEON_KEYS"]).items():
        url = f"https://console.neon.tech/api/v2/projects/{access['project_id']}"
        project = call(url, access["key"])["project"]
        branches = call(f"{url}/branches", access["key"])["branches"]
        points += [
            used("neon", name, resource, amount, NEON_FREE[resource])
            for resource, amount in {
                "compute": project["compute_time_seconds"],
                "transfer": project["data_transfer_bytes"],
                # A new branch has no size yet.
                "storage": sum(b.get("logical_size") or 0 for b in branches),
            }.items()
        ]
    return points


# ─── Modal ───────────────────────────────────────────────────────────────────
def ask_modal(*command):
    """Its costs are only in its own program."""
    run = subprocess.run(
        ["modal", "billing", *command, "--json"],
        capture_output=True,
        text=True,
        timeout=120,
    )
    if run.returncode:
        raise RuntimeError(run.stderr.strip()[-300:])
    return json.loads(run.stdout)


def modal():
    points = read_modal(ask_modal("summary"))
    # Modal's docs keep this report for paid plans, but it answers on ours. If it
    # stops, only the costs by app are missing: not worth an email every 6 hours.
    try:
        points += read_modal_apps(ask_modal("report", "--for", "this month"))
    except Exception as error:
        print(f"modal, by app: {type(error).__name__}: {error}", file=sys.stderr)
    return points


def read_modal(summary):
    metered = summary["metered_cost"]
    return [
        cost("modal", summary["billed_cost"], "USD", "billed"),
        cost("modal", metered, "USD", "before credits"),
        # The models that Modal serves, billed by the token.
        cost("modal", summary["metered_cost_breakdown"].get("llm_tokens", 0), "USD", "inference"),
        used("modal", "account", "credits", metered, MODAL_FREE),
    ]


def read_modal_apps(report):
    """Since the 1st, before the credits. It has a row for each app and day, and
    an app that is deployed anew can come under a second id."""
    apps = {}
    for row in report:
        apps[row["description"]] = apps.get(row["description"], 0) + float(row["cost"])
    return [
        ("provider_app_cost", {"provider": "modal", "name": name, "currency": "USD"}, amount)
        for name, amount in apps.items()
    ]


# ─── Grafana ─────────────────────────────────────────────────────────────────
def to_otlp(points, now):
    metrics = {}
    for name, labels, value in points:
        attributes = [{"key": k, "value": {"stringValue": v}} for k, v in labels.items()]
        metrics.setdefault(name, []).append(
            {"attributes": attributes, "asDouble": value, "timeUnixNano": str(now)}
        )
    service = {"key": "service.name", "value": {"stringValue": "usage"}}
    return {
        "resourceMetrics": [
            {
                "resource": {"attributes": [service]},
                "scopeMetrics": [
                    {
                        "metrics": [
                            {"name": name, "gauge": {"dataPoints": data}}
                            for name, data in metrics.items()
                        ]
                    }
                ],
            }
        ]
    }


def send(points):
    login = f"{os.environ['GRAFANA_USER']}:{os.environ['GRAFANA_TOKEN']}"
    answer = call(
        os.environ["GRAFANA_OTLP_URL"].rstrip("/") + "/v1/metrics",
        body=to_otlp(points, time.time_ns()),
        headers={"Authorization": "Basic " + base64.b64encode(login.encode()).decode()},
    )
    if int(answer.get("partialSuccess", {}).get("rejectedDataPoints", 0)):
        raise RuntimeError(f"Grafana refused points: {answer}")


def main():
    providers = {"google": google}
    if os.environ.get("NEON_KEYS"):
        providers["neon"] = neon
    if os.environ.get("MODAL_TOKEN_ID"):
        providers["modal"] = modal

    points, failed = [], False
    for name, read in providers.items():
        try:
            points += read()
            print(f"{name}: ok")
        except Exception as error:
            failed = True
            print(f"{name}: {type(error).__name__}: {error}", file=sys.stderr)
    if points:
        send(points)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
