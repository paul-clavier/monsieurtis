# `infra/identity`

The sign-in of every app: one Cloud Run service with [Ory](https://www.ory.sh)'s servers, and
[Crocus](../../apps/crocus) for the pages.

```
 login.  ┐                    ┌ caddy (8080, the only one that can be reached)
         ├─► Worker ─────────►├─► crocus  the pages: sign in, consent, denied
 oauth.  ┘   + secret header  ├─► kratos  who you are: passwords, Google, sessions
                              ├─► hydra   tokens for the apps (OAuth2, OpenID Connect)
                              └── keto    who may use which app
```

| File           | Purpose                                                              |
| -------------- | -------------------------------------------------------------------- |
| `variables.tf` | **Who may do what**: `registered_apps`, `user_groups`, `owner_email` |
| `service.tf`   | The five containers, and the two hostnames                           |
| `setup.tf`     | The job before each deploy: migrations, OAuth clients, access rights |
| `secrets.tf`   | The secrets that come from people                                    |
| `image/`       | The servers, their config, and that job, in one image                |

From scratch: [BOOTSTRAP.md](BOOTSTRAP.md).

## Why one service

The servers call each other several times for a sign-in. Apart, each would sleep and have to
wake up in turn; together they start at once and talk on `localhost`, where their admin APIs,
which have no password, can't be reached from outside. Caddy only takes calls with the secret
that our Worker adds.

There is one instance at most, paid only while it answers: between two calls it is paused, and
after about 15 minutes without any it stops. But Kratos sends its emails after it has answered,
when it may be paused already. So the calls that can write one go through Crocus, which keeps
the answer until the email is sent, 8 seconds at most (`apps/crocus/src/server/emails.ts`).

## Change who may do what

There is no admin page: change `variables.tf`, and merge.

- **An app** (`registered_apps`): its id, where to come back after signing in, and `gated` if
  not everyone may use it. An app that is removed is deleted from Hydra.
- **A group** (`user_groups`): its members, by their Kratos id, and its apps (`["*"]` for all
  but those that are `owner_only`).
  `admin_of` makes them admins of an app too.
- **The owner** (`owner_email`) has every right.

The job makes the servers match these: it adds what is missing, and **removes what isn't here**.

## Change a server's version

1. Read the release notes: some migrations can't be undone.
2. Change it in `image/Dockerfile`. One version for the server and its migration, as it is the
   same image.
3. Run a backup first: `gcloud run jobs execute identity-backup --region europe-west1 --wait`.

## Good practice

- **Never change the three `SECRETS`** without a plan: with another `HYDRA_SYSTEM_SECRET` or
  `KRATOS_CIPHER_SECRET`, the data they encrypted can't be read any more.
- **Crawlers don't reach it.** Each start takes seconds, and is paid. So the Worker only
  lets the paths of `service.tf` through, and sends who opens `login.` with neither cookies
  nor a challenge to the homepage. A new page of Crocus is added by itself; a new path of
  Kratos or Hydra is not.
- **Nothing runs between two calls.** A path of Kratos that can write an email must be in
  `@emails` of the `Caddyfile`, and work for later belongs in a job.
- **The database sleeps too**, after 5 minutes, and closes its connections. `image/serve.sh`
  makes the servers drop them before that: without it, the next call can fail.
- **Never change `oauth.monsieurtis.com`**: it is in every token, and every app checks it.
- **Apps talk to `https://oauth.monsieurtis.com`**, like any other client. They verify a token
  with its public keys, and never call the servers' private APIs.
- **All clients are public** (PKCE). An app that would need a secret is a new case: decide on it
  first.
- **After a new secret in 1Password**: `make sync-secrets`, and add 1 to `secrets_version`.
