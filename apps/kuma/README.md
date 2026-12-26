# Kuma

A desktop app for personal agents: sessions that run on your own computer, with
the tools you grant them. Electron and React around
[Pi](https://pi.dev), the agent harness. macOS first.

## Run it

```bash
bun run dev
bun run dev:no-auth   # as if signed in to MonsieurTis
```

On macOS, both run a copy of Electron named Kuma (`scripts/named-app.ts`), made
again when Electron or the icon changes. The first time, macOS asks to let it
use "Kuma Safe Storage", the key Kuma's secrets are encrypted with.

Then sign in to OpenRouter in Settings, or to ChatGPT, or use the Claude Code
installed on this computer. Everything is
kept in `~/.kuma`; `KUMA_HOME` moves it, to try things apart. Read only when running from the sources:

| Variable              | For                                |
| --------------------- | ---------------------------------- |
| `KUMA_NO_AUTH=1`      | As if signed in to MonsieurTis     |
| `KUMA_HIDDEN=1`       | No window on the screen, for tests |
| `KUMA_ISSUER_URL`     | Another identity server            |
| `KUMA_OPENROUTER_URL` | Another server than OpenRouter     |
| `KUMA_CHATGPT_URL`    | Another server than OpenAI's       |
| `KUMA_GEMINI_URL`     | Another server than Gemini's       |
| `KUMA_GROQ_URL`       | Another server than Groq's         |
| `KUMA_REMOTE`         | A server already running, as JSON  |
| `KUMA_GATEWAY_URL`    | Another gateway than MonsieurTis's |

The sign-in uses the `kuma` client of `infra/identity/variables.tf`. Anyone
can download and use Kuma without it. What goes through MonsieurTis needs an account with
access to Kuma: today, routines and webhooks (`forUsers` in `index.ts`), and the
uploads of sessions (`session-sync.ts`).

## Release it

```bash
bun run package             # release/Kuma-<this Mac's kind>.dmg
bun run package arm64 x64   # for both
```

`scripts/package.ts` puts together what was built and the packages `bun.lock` names,
and refuses to run when an env file has values: the app comes with no key. To release,
raise the version in `package.json` and push to `app_kuma_main`: `kuma-release.yml`
makes the GitHub release, which `site/` (kuma.monsieurtis.com) and its `install.sh`
download from.

The app isn't signed by Apple. Downloaded by a browser, it only opens after "Open
Anyway" in System Settings; `install.sh` has no such step.

An installed Kuma looks for a new release when it starts and every four hours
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

An agent browses in the browser panel of its session (`connectors/browser.ts`), on the
page the user sees there. Nothing opens outside of Kuma.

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
  sign-ins are encrypted by Chromium, with its own keychain entry ("Kuma
  Safe Storage").
- **Kuma ships with no key.** The user's own (OpenRouter, Gemini, Groq, Modal, Google) are entered
  next to what they are for: in Settings under Models and Remote, and in Connectors
  (`keys.ts`). The window is only told which ones are set.
- **What was used** shows in the ring next to the model, and in Settings under each
  provider (`usage.tsx`). Limits are only those the provider gives: the plan's, asked of
  Claude Code (`get_usage`, which uses none of it, for all that runs on the plan);
  OpenRouter's free requests of the day (`/api/v1/key`); Groq's, read in the headers of its
  last answer, so unknown until there is one. ChatGPT and Gemini give none. The tokens of
  this computer's sessions are counted by day (`tokens` in `store.ts`), those of the
  server's aren't.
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
- **Gemini models run on the user's own key**, made in Google AI Studio
  (`gemini-account.ts`). Kuma lists those with a free tier: Google only says which
  on its pricing page, so `FREE_TIER` is kept by hand. A key of a project with
  billing is charged for them. On the free tier Google may read what is sent, and
  its terms ask for a paid project to offer an app in the EEA, Switzerland and the
  UK: the form says so, and Kuma must never ship or share a key of its own.
- **Groq models run on the user's own key** too (`groq-account.ts`), with `groq:`
  before their name: OpenRouter has the same ones. Its free plan allows about 8,000
  tokens a minute, and Kuma's tools alone take about 3,000 of them each time.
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
- **Light loads nothing by itself** (`shared/mentions.ts`). It comes with Kuma, like
  Default: both can be changed, not deleted. A connector or a skill is loaded for the
  session when the user writes its name, `@files` or `/plan`. Only what the user typed
  counts, or a trigger's own prompt: never what a webhook was sent. Approvals are the
  same. In any other profile, what is off stays off.
- **Auto never asks** (`ask` in `hub.ts`): what another profile would ask about runs at
  once, scripts to keep included. What is off, protected files and the terminal's
  sandbox stay as they are. Kept scripts run outside the sandbox, so there Auto trusts
  the agent with all that the user can do.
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
  written meanwhile answers it. Triggered sessions, side chats
  and Light can't ask.
- **A profile or a skill keeps its last 50 versions**, in the `versions` table.
- **A script is kept when the user asks** (`~/.kuma/tools`, in Artefacts under Scripts), with
  the session it comes from. One written by an agent is read by the user first:
  `script_save` always shows it, except in Auto, and keeps what was
  shown. `script_run` runs it at once, and `kuma run` does from any terminal. Scripts
  run outside the sandbox.
- **Sessions can be uploaded too** (`session-sync.ts`), when the user turns it on in
  Settings. Kuma sends them to the gateway with the user's sign-in: the app has no key of
  the storage. Everything is compressed, then encrypted here with a key that never leaves
  the user's computers (`session-copy.ts`): we can't read it, nor give back a lost
  recovery key. The profiles, artefacts, attachments, folders and side chats aren't
  uploaded, nor what is on the user's own server.
- **A session goes up once it is quiet for 10 minutes, and only what is new.** Its file
  only gets longer, so each upload is a part that goes at an offset, after the last one.
  It is known by its UUID; the title is among its details, which are apart and can change.
- **A conversation unused for 30 days is then only online**, and is fetched when it is
  opened. It leaves this computer only if the same version is online and the
  recovery key was copied. With uploads off, nothing is ever deleted. Its title and the text
  that search looks in stay.
- **No upload takes the place of another**: the gateway refuses a part at the wrong
  offset. A session that went on on two computers stays as it is on each. A deleted one
  leaves an empty file, which tells the other computers.
- **Past sessions can be searched and read** (`session_search`, `session_read`), after
  asking: they may hold private things, and a page or a webhook could want them. Those of
  the server are only seen from the server.

A connector is an account at a provider, with the name the user gave it: there can be
several of the same provider, for different profiles. Providers are in
`shared/connector-providers.ts`, with only MCP servers that let any app register. Kuma
shows whose account it is when the sign-in or a tool of the server says it
(`readAccount` in `connectors/mcp.ts`). Two can't have the same name: their tools and their
`@` are made of it. Logos are those of `simple-icons`.

Apps sign in through the browser, one at a time. Google's need an OAuth client of
one's own (a "Desktop app" client), asked for once, in Connectors. They answer without a sign-in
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
`uv`. It signs in with the token entered there, or else as Modal's CLI already is on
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
  sends it the profiles, skills, groups and keys (OpenRouter, Gemini, Groq) before each start.
- **`src/sandbox/runner.ts`** calls the server, with a pass that works once. The
  bridge's calls go through that connection.
- **No key or sign-in enters a sandbox**: the server adds it to the call.
- **A session has one sandbox**, for Pi, the user's terminal and what the panels ask
  (`sandbox-protocol.ts`). It ends 30 seconds after its last use, or 15 minutes after the
  terminal's. To only look at the changes starts none: the last ones seen are shown.
  Pi's file tools, attachments and what the user's panels run there run as the agent's
  user, which can't read Pi's files. A terminal left printing ends an hour after the
  last key.
- **What it costs** is what Modal says (`modal billing`, `modalUsage` in `modal.ts`), since
  the first of the month in UTC. Image builds count for the account, not for Kuma.
- **The app updates the server by itself** when `REMOTE_VERSION` was raised, once nothing
  runs there: an update would cut off an answer. It tries once each time Kuma is opened;
  after that, Settings has a button. An app run from the code never does it.
- **A question can wait for days**: after 10 minutes the sandbox stops, and what
  waits is kept in the database (`parked.ts`), so the server can sleep too. The
  answer starts another sandbox, which is given the same calls again: no model
  is asked to repeat them.
- **Only this app opens the server**, with a key that Modal has the hash of. What
  the server keeps is encrypted with another. A webhook's address is a secret.
- **`remote/server.py`** is the only Python: what only Modal's library can do.

On the server there are OpenRouter, Gemini and Groq, with the user's keys, and ChatGPT with
a sign-in of its own: it is made in this computer's browser, handed over, and renewed by
the server only, since a refresh token is good for one use. Claude Code stays on the
computer: its sign-in isn't Kuma's to pass on. There is no connector to sign in to yet. A sandbox lasts 24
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
- **Browser**: one page that the user and the session's agent share, with cookies of
  its own: the agent is signed in where the user is. It gets nothing of Kuma
  (`guardBrowserPanel` in `index.ts`). The window holds the pages
  (`hooks/browser-pages.tsx`), and one that an agent opened goes on when its panel is
  closed or another session is shown. So on macOS closing the window only hides it.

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

- **Only for a linked server**: the app of someone who signed in links their server to
  their account (`PUT /servers/<token>`), and signing out unlinks it. For any other server
  the gateway refuses routines, and answers 404 to webhooks.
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
- **Sessions**: `/sessions` takes the encrypted sessions of who is signed in, checked
  with the token of MonsieurTis's login. `PATCH /sessions/<id>` with an `Upload-Offset`
  adds a part, or answers 409 when it isn't where the last one ends. Any S3 storage
  holds them (`S3_*`), under `users/<user>/sessions/<id>/`. S3 can't add to a file, so each
  part is one. A part has 5 MB at most, and a user 2 GB. Without a bucket it answers that
  sessions can't be uploaded, and the rest works.
- **`infra/`** deploys it, with the site, when `main` is merged into `app_kuma_main`.

Limits: Claude Code keeps its own copy of its conversations in `~/.claude`, which
deleting a session in Kuma leaves there. A routine of this computer runs while Kuma is open (one missed
runs once at the next start). A webhook
is lost if the gateway crashes during its first try.
