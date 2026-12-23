# Kuma

A desktop app for personal agents: sessions that run on your own computer, with
the tools you grant them. Electron and React around
[Pi](https://pi.dev), the agent harness. macOS first.

## Run it

```bash
bun run dev:no-auth   # without the MonsieurTis sign-in
bun run dev           # with it
```

Then add a Groq key in Settings. Everything is kept in `~/.kuma`; `KUMA_HOME`
moves it, to try things apart. Read only when running from the sources:

| Variable            | For                                        |
| ------------------- | ------------------------------------------ |
| `KUMA_NO_AUTH=1`    | No sign-in                                 |
| `KUMA_ISSUER_URL`   | Another identity server                    |
| `KUMA_GROQ_URL`     | Another OpenAI-compatible server than Groq |
| `KUMA_WEBHOOK_PORT` | Another port for webhooks (47615)          |

The sign-in uses the `kuma` client of `infra/identity/variables.tf`. The app is
gated: a person needs access to it, like Linlin.

## How it works

```
window (React) ──ipc── main process ──stdio── pi --mode rpc   (one per session)
                         │      ▲                │
             SQLite, keys,      └──── bridge ────┘  tools, approvals, Groq
             connectors             127.0.0.1
```

- **`src/main`** owns everything: the store, the sessions, the connectors, the
  triggers. The window only calls what `src/shared/api.ts` lists.
- **`src/extension`** runs inside Pi. It declares the granted tools and sends
  each call to the bridge. It enforces nothing.
- **`src/main/connectors/hub.ts`** is where a call is run, asked about or
  refused, from the session's profile (`grants.ts`).
- **`src/cli`** is `~/.kuma/bin/kuma`, for the user's own tools.

The agent's browser is Playwright's build of Chromium (Chrome for Testing), installed
from Connectors. Its profile is in `~/.kuma`, apart from the user's browser.

What to keep true when changing it:

- **The Groq key never reaches Pi**, nor what Pi runs: the bridge adds it.
  Secrets are encrypted with the keychain, and the window can't read them back.
- **A CLI a profile doesn't grant isn't reachable from the terminal either.**
  Commands run in a macOS sandbox (`sandbox.ts`) without that CLI, its login or
  Kuma's data. Elsewhere than on macOS there is no terminal.
- **An artefact has no network and no access to the app.** It is shown in a
  sandboxed frame and only gets `kuma.getState()` and `kuma.setState()`.
- **A tool written by an agent is off** until the user has reviewed it.

Limits: routines run while Kuma is open (one missed runs once at the next
start), and webhooks only answer on this computer.
