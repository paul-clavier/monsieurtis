"""Hawkeye's agent on Modal: this file only starts its server (`src/main.ts`).

CI deploys it, with GEMINI_API_KEY and HAWKEYE_API_URL in the environment:

    bun run build && modal deploy modal_app.py
"""

import os
import subprocess
from pathlib import Path

import modal

HERE = Path(__file__).parent
NODE = "v24.12.0"
PORT = 8000

app = modal.App("hawkeye-agent")

image = (
    modal.Image.debian_slim(python_version="3.13")
    .apt_install("curl", "xz-utils")
    .run_commands(
        f"curl -fsSL https://nodejs.org/dist/{NODE}/node-{NODE}-linux-x64.tar.xz"
        " | tar -xJ -C /usr/local --strip-components=1"
    )
    .add_local_file(HERE / "dist" / "server.mjs", "/agent/server.mjs")
)

# Read here when it is deployed. The container gets them from Modal.
settings = (
    {name: os.environ[name] for name in ("GEMINI_API_KEY", "HAWKEYE_API_URL")}
    if modal.is_local()
    else {}
)


@app.function(
    image=image,
    secrets=[modal.Secret.from_dict(settings)],
    cpu=0.125,
    memory=256,
    # What an attack, or a success, can cost at most.
    max_containers=2,
    scaledown_window=60,
    timeout=180,
    # It reads what strangers write: it has no rights on our Modal account.
    restrict_modal_access=True,
)
@modal.concurrent(max_inputs=20)
# Modal refuses who doesn't have our token, before it starts anything.
@modal.web_server(PORT, startup_timeout=30, requires_proxy_auth=True)
def web():
    subprocess.Popen(
        ["node", "/agent/server.mjs"],
        env={**os.environ, "HOST": "0.0.0.0", "PORT": str(PORT)},
    )
