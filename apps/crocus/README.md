# Crocus — the MonsieurTis SSO console

TanStack Start app that owns every user-facing surface of the Ory stack:

| Route           | Role                                                                                         |
| --------------- | -------------------------------------------------------------------------------------------- |
| `/`             | Post-login launcher — lists the apps the user can reach                                      |
| `/login`        | Hydra → Kratos bridge: handles `?login_challenge=…` from Hydra                               |
| `/registration` | Bounces to the Kratos browser registration flow                                              |
| `/recovery`     | Bounces to the Kratos password reset flow                                                    |
| `/consent`      | The **Keto gate**: `?consent_challenge=…` from Hydra; denies via redirect to `/denied?app=…` |
| `/logout`       | Ends the SSO session; handles `?logout_challenge=…` from Hydra (see [Logout](#logout))       |
| `/denied`       | Friendly "no access to {app}" page with the user's app launcher                              |
| `/token-hook`   | Called by Hydra before each token: checks access again, adds the roles (see [Roles](#roles)) |
| `/healthz`      | Liveness probe                                                                               |

## Architecture

- Every admin call (Kratos admin, Hydra admin, Keto read) happens inside a
  `createServerFn` handler — admin URLs live only in the Node runtime.
- All Ory helpers come from `@monsieurtis/ory` (workspace package).
- All UI components come from `@monsieurtis/ui` (workspace package).
- Server-only modules live under `src/server/` and import `process.env`.

## Logout

There are two sessions behind a sign-in: the Kratos session (cookie on the
login host, what Crocus uses) and the Hydra login session (cookie on the
oauth host, what lets Hydra skip the login step for an OAuth client). Each
app also holds its own tokens. "Sign out" in an app only drops those tokens;
a full SSO sign-out has to end both sessions.

**From Crocus** (`/logout` with no query): Crocus goes through the Kratos
browser logout, which redirects to `/` and then to `/login`.

**From an app (RP-initiated logout):**

```
app ──► {issuer}/oauth2/sessions/logout?id_token_hint=…&post_logout_redirect_uri=…
         Hydra checks the id_token and that the URI is in the client's
         post_logout_redirect_uris, then redirects to urls.logout:
    ──► login.<domain>/logout?logout_challenge=X
         1. GET  /admin/oauth2/auth/requests/logout   (challenge still valid?)
         2. Kratos session present → Kratos browser logout with
            return_to = /logout?logout_challenge=X&kratos=done
    ──► login.<domain>/logout?logout_challenge=X&kratos=done
         3. PUT  /admin/oauth2/auth/requests/logout/accept
            → ends the Hydra login session, returns redirect_to
    ──► {issuer}/oauth2/sessions/logout?logout_verifier=…
    ──► post_logout_redirect_uri (back in the app, signed out)
```

Notes:

- Kratos only accepts `return_to` URLs on the login host
  (`selfservice.allowed_return_urls`), so Crocus can't send the browser from
  Kratos straight to Hydra. It returns to `/logout` first, and `kratos=done`
  stops a second Kratos round trip.
- An app opts in by listing its URIs in `post_logout_redirect_uris` in
  `var.registered_apps` (`infra/identity/variables.tf`). Without an
  `id_token_hint` or a registered URI, Hydra ends the flow on its own
  default post-logout page.
- Browser apps use `OidcClient.logoutEverywhere()` from
  `@monsieurtis/ory-react`: it revokes the refresh token, clears the local
  tokens and starts the redirect above. Linlin exposes it as "Sign out
  everywhere" in the user menu.
- Other apps keep the tokens they already hold: nothing here revokes them
  (no front- or back-channel logout is configured). They hit the login
  screen the next time they need Hydra.

## Roles

Hydra calls `POST /token-hook` before it issues a token, at sign-in and each time an app renews one
(every hour). Crocus asks Keto, and:

- refuses it if the user no longer has access to the app. The app then signs them out;
- otherwise writes the apps that the token opens, with their roles in each, as `ext.apps`:
  `{"linlin": ["admin"]}`. Those are the client's own app, and the app of each scope
  (`linlin:read`). An app that the user has no access to is left out.

An API reads them from the token, and never calls Keto. So one sign-in in the `tis` CLI, or in the
MCP gateway, opens all the apps of its user. The hook needs a secret that only Hydra has:
`TOKEN_HOOK_SECRET`. Roles are given in `infra/identity/variables.tf` (`admin_of`).

If Crocus doesn't answer, no token is issued.

## Running locally

Crocus needs Ory's servers. Their image and config are in `infra/identity/image`; run them with
a Postgres, and with their public addresses on localhost.

Then:

```bash
KRATOS_PUBLIC_URL=http://localhost:4433 \
KRATOS_ADMIN_URL=http://localhost:4434 \
HYDRA_ADMIN_URL=http://localhost:4445 \
KETO_READ_URL=http://localhost:4466 \
PUBLIC_AUTH_ORIGIN=http://localhost:3001 \
TOKEN_HOOK_SECRET=local \
bun run dev
```

## Deploying

It is a container of the sign-in's service, next to Ory's servers: a merge into
`infra_identity_main` builds its image and deploys it. See `infra/identity`.

`KRATOS_INTERNAL_URL` is optional: where the server reaches Kratos, when that is shorter than the
public address.
