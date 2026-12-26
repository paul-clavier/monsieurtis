# Kuma

A desktop app for personal agents: sessions that run on your own computer, with
the tools you grant them. Electron and React around
[Pi](https://pi.dev), the agent harness. macOS first.

## Run it

```bash
bun run dev:no-auth   # without the MonsieurTis sign-in
bun run dev           # with it
```

On macOS, both run a copy of Electron named Kuma (`scripts/named-app.ts`), made
again when Electron or the icon changes. The first time, macOS asks to let it
use "Kuma Safe Storage", the key Kuma's secrets are encrypted with.

Then sign in to OpenRouter in Settings, or to ChatGPT, or use the Claude Code
installed on this computer. Everything is
kept in `~/.kuma`; `KUMA_HOME` moves it, to try things apart. Read only when running from the sources:

| Variable              | For                               |
| --------------------- | --------------------------------- |
| `KUMA_NO_AUTH=1`      | No sign-in                        |
| `KUMA_ISSUER_URL`     | Another identity server           |
| `KUMA_OPENROUTER_URL` | Another server than OpenRouter    |
| `KUMA_CHATGPT_URL`    | Another server than OpenAI's      |
| `KUMA_REMOTE`         | A server already running, as JSON |
| `KUMA_RELEASES`       | Another place for new versions    |

The sign-in uses the `kuma` client of `infra/identity/variables.tf`. The app is
gated: a person needs access to it, like Linlin.

## Release it

```bash
bun run package             # release/Kuma-<this Mac's kind>.dmg
bun run package arm64 x64   # for both
```

`scripts/package.ts` puts together what was built and the packages `bun.lock` names,
and refuses to run when an env file has values: the app comes with no key. To release,
raise the version in `package.json` and merge `main` into `app_kuma_main`:
`kuma-release.yml` puts it in Kuma's bucket, under `releases/`, and tags the commit.

Everyone sees kuma.monsieurtis.com, and only people with access to Kuma download from
it. The gateway checks their MonsieurTis account, then gives a link to the bucket that
works for five minutes:

| Who                    | Signs in                                | Then asks for                |
| ---------------------- | --------------------------------------- | ---------------------------- |
| The page's buttons     | through the gateway, `/download/<arch>` | nothing: the download starts |
| `install.sh`           | in the browser, back to a local port    | `/releases/<version>/<arch>` |
| Kuma's "Update" button | already did                             | `/releases/<version>/<arch>` |

`/releases/latest` is open to all: a version number and checksums. Never put the app in
a GitHub release or a plain workflow artifact, as this repository is public. Its sources
are too: this keeps the app from being handed out, not from being built.

A version takes 400 MB, and R2 is free up to 10 GB: delete old ones now and then.

The app isn't signed by Apple. Downloaded by a browser, it only opens after "Open
Anyway" in System Settings; `install.sh` has no such step.

An installed Kuma looks for a new version when it starts and every four hours
(`updates.ts`). On the user's click it downloads the image, checks it against the
release's checksums, and takes the old app's place when Kuma restarts.

## How it works

```
window (React) ──ipc── main process ──stdio── pi --mode rpc   (one per session,
                                                or claude --print)
                         │      ▲                │
             SQLite, keys,      └──── bridge ────┘  tools, approvals, models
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

- **Every credential is a secret of the store**: encrypted in `kuma.db` with a
  key that the login keychain holds ("Kuma secrets", `keychain.ts`). macOS's `security`
  reads it, so an update that Apple didn't sign asks for no password. The other side
  of it: a program that the user runs outside of the sandbox could ask `security` too.
  The window can't read the secrets back. `gh` only signs in through a file: it is in `runtime/passing`
  until the sign-in ends. So do `kubectl`, `gh`, `git` and Modal's CLI for the time
  of a command, in a folder that only the sandbox of that command opens. **Never in a
  variable**: any program of the user, an agent's command too, can read the environment
  another was started with. Pi gets its pass by a pipe (`place.ts`). What is left: the
  keys the user gives a custom CLI or a local MCP server, which are variables. The browser's
  sign-ins are encrypted by Chromium, with its own keychain entry ("Chromium
  Safe Storage").
- **Kuma ships with no key.** The user's own (OpenRouter, Modal, Google) are entered in
  Settings, under Keys (`keys.ts`). The window is only told which ones are set.
- **No provider's key or login reaches Pi**, nor what Pi runs: the bridge adds it.
- **Free models run on OpenRouter**, signed in to in the browser, where Google
  is one of the ways in (`openrouter-account.ts`). MonsieurTis SSO can't do that
  sign-in for the user: OpenRouter takes no other site's identity. Only models
  that cost nothing and can use tools are listed.
- **ChatGPT models run on the user's own plan**, through OpenAI's "Sign in with
  ChatGPT" for apps that run on the user's computer (`chatgpt-account.ts`). It is
  a preview, for open-source and locally hosted apps: a paid or a hosted Kuma
  has to ask OpenAI first. Kuma says it is Kuma, and signing out ends its access
  at OpenAI too. A plan takes fewer fields than the API: `planRequest` keeps the
  ones it takes.
- **Free models are often overloaded**: each request names two others that can
  answer instead, all free, and the next try names two more.
- **Claude models run in the user's own Claude Code**, unmodified
  (`claude-program.ts`). Anthropic doesn't let another app offer its login or
  hold it: Claude Code signs in on Anthropic's page and keeps the login, and Kuma
  never reads it. It gets none of its own tools nor the user's setup, only Kuma's
  tools, over MCP (`claude-tools.ts`): the profile, the approvals and the sandbox
  are the same as with Pi. `claude-events.ts` turns its messages into Pi's. A
  conversation stays with the program that started it.
- **Nothing else comes from this computer's logins.** Each access (a GitHub account, a
  cluster, a CLI's keys) is set up in Connectors and kept encrypted. `gh`, `git`,
  `kubectl` and `uv` are Kuma's own copies (`programs.ts`, pinned with their
  checksums), given their secret for the time of a call. Other CLIs run the
  program found on this computer, with a home folder of their own.
- **A profile grants tools in two packages, Read and Write** (`shared/access.ts`): a
  tool's own mode, else its package's, else its default. The commands of `gh`, `git`
  and `kubectl` are sorted in `cli-commands.ts`, and what isn't known is a Write. An MCP
  server says which of its tools only read; when it doesn't, their names do.
- **A profile can keep a GitHub account to some repositories**
  (`connectors/repositories.ts`), each to read or to write. The login itself reaches
  them all, so Kuma refuses, before asking, any command whose repository it can't
  tell. A new `gh` command stays refused there until it is listed.
- **The terminal has no access at all.** Commands run in a macOS sandbox
  (`sandbox.ts`) without the user's logins (`laptop-logins.ts`), the keychain or
  Kuma's data, and can't change what this computer runs by itself (shell startup
  files, programs, login items). It can't move the folders these are in either, or
  replace a link that leads to them. So no agent installs a program for the whole
  computer (`brew install`, `bun add -g`). Elsewhere than on macOS there is no terminal.
- **A file tool opens the path that was decided on** (`namedPath` in `grants.ts`), not
  the name the agent gave. While a session's commands run they could put a link in its
  place: `file-tools.ts` reads nothing that moved, and writes through their sandbox.
- **A kubeconfig runs nothing.** Only the chosen context is kept, without the
  programs it names: a token takes their place.
- **Groups of artefacts are kept on this computer**, for the server's artefacts too. An
  agent that saves an artefact again leaves the name the user gave it.
- **An artefact has no network and no access to the app.** Its policy says so, and the
  window it is in has none (`index.ts`). WebRTC follows no policy, and would
  look up any name: the preload script takes it out of each frame first. A page is shown in a
  sandboxed frame and only gets `kuma.getState()` and `kuma.setState()`. The other
  kinds (`artefact-kinds.ts`: text, tables, images, PDF) run nothing.
- **What a webhook was sent isn't the user's word.** The agent is told so, and gets
  12,000 characters of it at most (`payloadBlock` in `triggers.ts`).
- **Files given with a message are kept next to the session** (`attachments.ts`), and the
  message ends with their paths. Images also go to the model. The session can read that
  folder without asking.
- **A question of the agent (`ask_user`) waits like an approval does**, and a message
  written meanwhile answers it. Triggered sessions and side chats can't ask.
- **A profile or a skill keeps its last 50 versions**, in the `versions` table.
- **A tool written by an agent is read by the user first.** `create_tool` adds one to
  the `kuma` CLI: its script is always shown in the session, whatever the profile
  allows, and `run_tool` runs it at once. Tools run outside the sandbox.

Apps sign in through the browser, one at a time. Google's need an OAuth client of
one's own (a "Desktop app" client), asked for once, there or in Settings. They answer without a sign-in
until a tool is called, so Kuma signs in before connecting to them.

Next to a session, the Environment panel shows where it runs, what it made and what it
changed since the main branch (`main/changes.ts`). Its buttons only write to the session,
which commits or opens the pull request with its own accesses and approvals.

The window has a light and a dark theme, each with its own colour
(`utils/theme.ts`, `styles.css`). A colour is a hue and a few strengths.

## Remote

Sessions, routines and webhooks can run on the user's own
[Modal](https://modal.com) account, and go on with the computer closed. "Set up"
in Settings puts Kuma's server there, with Modal's CLI, run by Kuma's own copy of
`uv`. It signs in with the token entered under Keys, or else as Modal's CLI already is on
this computer.

```
app ──https, wss── server (one small container, asleep when idle)
                      │ keeps sessions, sign-ins (encrypted), files' volume
                      ▲
                      └──wss── sandbox (one per session): runner ── pi
```

- **`src/main/core.ts`** is Kuma without a window: the app and the server
  (`src/server`) both run it. `place.ts` is where Pi runs: this computer, or a
  sandbox (`src/server/sandboxes.ts`).
- **`src/main/remote.ts`** joins the server's sessions to this computer's, and
  sends it the profiles, skills, groups and OpenRouter key before each start.
- **`src/sandbox/runner.ts`** calls the server, with a pass that works once. The
  bridge's calls go through that connection.
- **No key or sign-in enters a sandbox**: the server adds it to the call.
- **A session has one sandbox**, for Pi, the user's terminal and what the panels ask
  (`sandbox-protocol.ts`). It ends 30 seconds after its last use, or 15 minutes after the
  terminal's. To only look at the changes starts none: the last ones seen are shown.
  Pi's file tools, attachments and what the user's panels run there run as the agent's
  user, which can't read Pi's files. A terminal left printing ends an hour after the
  last key.
- **The server is updated from Settings** when `REMOTE_VERSION` was raised.
- **A question can wait for days**: after 10 minutes the sandbox stops, and what
  waits is kept in the database (`parked.ts`), so the server can sleep too. The
  answer starts another sandbox, which is given the same calls again: no model
  is asked to repeat them.
- **Only this app opens the server**, with a key that Modal has the hash of. What
  the server keeps is encrypted with another. A webhook's address is a secret.
- **`remote/server.py`** is the only Python: what only Modal's library can do.

On the server there is OpenRouter only (ChatGPT's and Claude Code's sign-ins are
for the user's computer), and no connector to sign in to yet. A sandbox lasts 24
hours at most, and a lost connection ends the answer that was being written.
Modal bills what is over the month's free credits: set a budget in its settings.

`remote/` is built into `dist/remote` (`scripts/build-remote.sh`).

A session has three panels, opened from its top bar or the View menu:

- **Side chat** (`openSideChat` in `sessions.ts`): a hidden session next to this one.
  It is told what was said there, adds nothing to it, and can only read files.
  A remote one has a sandbox of its own, with the session's folder.
- **Terminal** (`terminal.ts`): the user's own shell, outside of the sandbox. No agent
  reads it or writes in it. It goes on while its panel is closed, until Kuma quits.
  That of a remote session is in its sandbox, as the agent's own user: what the agent
  left running there could read it, so type no password in it.
- **Browser**: a page for the user, with cookies of its own. It gets nothing of Kuma
  (`guardBrowserPanel` in `index.ts`), and isn't the Chromium that agents use.

## Routines and webhooks

A routine starts a session on a schedule, in the user's time zone: remotely by default,
or on this computer. A webhook starts one for each call, always remotely, with what was
sent added to its prompt. Each has a name of its own among its kind, and the session list
groups its sessions under it (`trigger-tree.tsx`).

```
caller ── kuma.monsieurtis.com ─┐
                                ├─ the user's own Kuma server (Modal) ── sandbox
routines' clock ────────────────┘
└──────── services/gateway ─────┘
```

**`services/gateway`** is MonsieurTis's part, for every user of Kuma. It runs no agent: it
calls the user's server, which only then starts at Modal.

- **Webhooks**: it keeps nothing of them. The token in the address is `<server>.<secret>`
  in base64url, written by `shared/webhook.ts`, and only a Kuma server at Modal is ever
  called.
- **The clock**: when a remote routine is due, it calls the server. It knows the routine's
  id, schedule and time zone; its prompt and profile stay on the server. The server sends
  its routines when it starts and when they change (`server/clock.ts`), and is asked back
  before they are taken. Between two of them the gateway sleeps, and has itself called at the
  time of the next (`TASK_QUEUE_URL`, see `lib/packages/task-queue`). One missed runs once. A
  server that doesn't know a routine ten times in a row has it forgotten.
- **A sleeping server gets the call when it is up**: it is sent again for about two
  minutes, under the same id, which the server runs once (`triggers.ts`). A webhook's
  caller has an answer within 8 seconds, `started` or `pending`. A routine is tried again
  five minutes later.
- **`infra/`** deploys it, with the site, when `main` is merged into `app_kuma_main`.

Limits: Claude Code keeps its own copy of its conversations in `~/.claude`, which
deleting a session in Kuma leaves there. A routine of this computer runs while Kuma is open (one missed
runs once at the next start). A webhook
is lost if the gateway crashes during its first try.
