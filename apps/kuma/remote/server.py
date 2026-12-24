"""Kuma's server on Modal, and what only Modal's own library can do for it:
create sandboxes, and wake the server up for its routines.

The app deploys it (`src/main/modal.ts`), after building the sandboxes' image.
"""

import json
import os
import subprocess
import threading
import time
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import modal

HERE = Path(__file__).parent
MACHINES_PORT = 9001
NODE = "v24.12.0"

app = modal.App("kuma")
data = modal.Volume.from_name("kuma-data", create_if_missing=True, version=2)
work = modal.Volume.from_name("kuma-work", create_if_missing=True, version=2)
awake = modal.Dict.from_name("kuma-awake", create_if_missing=True)

sandbox_image = modal.Image.from_name("kuma-sandbox")
server_image = (
    modal.Image.debian_slim(python_version="3.13")
    .apt_install("curl", "xz-utils")
    .run_commands(
        f"curl -fsSL https://nodejs.org/dist/{NODE}/node-{NODE}-linux-x64.tar.xz"
        " | tar -xJ -C /usr/local --strip-components=1"
    )
    .add_local_file(HERE / "server.mjs", "/kuma/server.mjs")
)


class Machines(BaseHTTPRequestHandler):
    """Answers the server's process, on this container only."""

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        try:
            answer, status = getattr(self, f"do_{self.path[1:]}")(body), 200
        except Exception as error:  # noqa: BLE001
            answer, status = {"error": str(error)[:500]}, 500
        self.send_response(status)
        self.end_headers()
        self.wfile.write(json.dumps(answer or {}).encode())

    def do_start(self, body):
        machine = modal.Sandbox.create(
            "node",
            "/kuma/runner.mjs",
            app=app,
            image=sandbox_image,
            env=body["env"],
            volumes={"/work": work.with_mount_options(sub_path=body["sessionId"])},
            cpu=(0.25, 2),
            memory=(512, 4096),
            timeout=24 * 60 * 60,
        )
        return {"machine": machine.object_id}

    def do_stop(self, body):
        modal.Sandbox.from_id(body["machine"]).terminate(wait=True)

    def do_forget(self, body):
        try:
            work.remove_file(body["sessionId"], recursive=True)
        except (FileNotFoundError, modal.exception.NotFoundError):
            pass

    def do_wake_at(self, body):
        awake["at"] = body["time"]

    def log_message(self, *_):
        pass


@app.cls(
    image=server_image,
    secrets=[modal.Secret.from_name("kuma-server")],
    volumes={"/data": data},
    cpu=0.125,
    memory=256,
    # One, always: it is alone to write its data.
    max_containers=1,
    scaledown_window=60,
    timeout=24 * 60 * 60,
)
@modal.concurrent(max_inputs=1000)
class Kuma:
    @modal.enter()
    def start(self):
        machines = ThreadingHTTPServer(("127.0.0.1", MACHINES_PORT), Machines)
        threading.Thread(target=machines.serve_forever, daemon=True).start()
        self.server = subprocess.Popen(
            ["node", "/kuma/server.mjs"],
            env={
                **os.environ,
                "PORT": "8000",
                "KUMA_HOME": "/data/kuma",
                "KUMA_PUBLIC_URL": Kuma().web.get_web_url(),
                "KUMA_MACHINES_URL": f"http://127.0.0.1:{MACHINES_PORT}",
            },
        )

    @modal.web_server(8000, startup_timeout=60)
    def web(self):
        pass

    @modal.exit()
    def stop(self):
        self.server.terminate()
        self.server.wait(timeout=20)
        data.commit()


@app.function(schedule=modal.Cron("*/5 * * * *"), cpu=0.125, memory=128)
def wake():
    at = awake.get("at")
    if at and at <= (time.time() + 60) * 1000:
        # It runs its routines by itself once it is up.
        try:
            urllib.request.urlopen(Kuma().web.get_web_url(), timeout=60)
        except urllib.error.HTTPError:
            pass
