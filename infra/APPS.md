# Put an app online

How an app of `apps/<app>` gets its address, its data and its deploys, and who owns what.

## Four owners, in this order

```
infra/cloud       ──►  the landing zone   account, databases, bucket, their keys
infra/identity    ──►  the sign-in        OAuth client, who has access
apps/<app>/infra  ──►  the app            service, site, hostnames, queue
infra/monitoring  ──►  the watch          uptime check, names in the dashboards
```

- **Infra prepares, the app uses.** An app's root creates no database, bucket or key.
- **They meet in Secret Manager, by name.** `infra/cloud` writes `<app>-<ENV_NAME>`, and the app
  asks for `ENV_NAME`. No root reads another's state, and no key goes through GitHub.
- **The app's id ties it together**: the same for its folder, account, secrets, Neon project,
  bucket, OAuth client and branch. It matches `^[a-z][a-z0-9-]{2,20}$`.

## Where does it go?

The first yes wins:

| The resource…                                            | Goes in                           |
| -------------------------------------------------------- | --------------------------------- |
| is needed before any other root can run                  | `infra/bootstrap`                 |
| holds data, or a key to it                               | `infra/cloud`, through `var.apps` |
| says who can sign in, or use an app                      | `infra/identity`, `variables.tf`  |
| serves one app: service, site, hostname, queue, schedule | `apps/<app>/infra`                |
| would be written the same in a second root               | a module in `infra/modules`       |

## The app's code doesn't know where it runs

It is a container that listens on `PORT`, or a folder of files, and it reads its settings from
its environment. Then it runs the same on a laptop, and moving it again changes `infra` only.

| It needs…                             | It uses…                                         |
| ------------------------------------- | ------------------------------------------------ |
| a database                            | `DATABASE_URL`, plain Postgres                   |
| files                                 | the S3 API, with `S3_*`                          |
| something later, or in the background | `@monsieurtis/task-queue`, with `TASK_QUEUE_URL` |
| to know who is calling                | the token, checked with `OIDC_ISSUER_URL`        |

What the platform asks in return:

- **Nothing runs between two calls.** No timer, no work after the answer: the instance may have
  no CPU, or be gone. Put it in the task queue.
- **Nothing stays** in memory or on the disk from one call to the next.
- **It starts fast.** The first call after a pause waits for it. No migration at the start: they
  are a job, before the deploy.

## Secrets

| The secret…                          | How it gets to the app                                                                                                |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| is made by infra (database, bucket)  | `infra/cloud` writes it. Name it in `secrets` of the `service` module.                                                |
| comes from someone else (an API key) | 1Password → `make sync-secrets` → GitHub → an `ephemeral` variable → Secret Manager. See `infra/identity/secrets.tf`. |

Never in a file of the repository, an output, or `env`.

## Add an app

Each step is a pull request to `main`, then one from `main` to the branch that deploys it.

```md
### 1. infra/cloud, if it has data (`infra_cloud_main`)

- [ ] `var.apps`: `<app> = { databases = { <app> = "DATABASE_URL" }, bucket = true }`
      (a service without data still needs `<app> = {}`, for its account)

### 2. infra/identity, if people sign in (`infra_identity_main`)

- [ ] `var.registered_apps`: `<app>`, with its redirect addresses, and `gated`
- [ ] `var.user_groups`: who has access, if it is gated

### 3. apps/<app> (`app_<app>_main`)

- [ ] the package: see the `bootstrap-new-app` skill
- [ ] `infra/`: copy that of `sunny` (a site), or of `linlin` (a site and a service). Change the
      `key` in `backend.tf`
- [ ] `infra/tests/plan.tftest.hcl`, and the root in the matrix of `tofu-ci.yml`
- [ ] `.github/workflows/<app>-cd.yml`: copy that of the same app
- [ ] protect the branch `app_<app>_main`, and let it use the `production` environment

### 4. apps/tis, if its API is for the CLI and the AIs too (`app_tis_main`)

- [ ] the spec at `/api/openapi.json`, and in `apps/<app>/interfaces/openapi.json`: see
      `apps/tis/README.md`
- [ ] its scopes (`<app>:read`, `<app>:write`) in `tis-mcp` and `tis-cli`, in infra/identity
- [ ] the app in `var.apps` of `apps/tis/infra`, and in `apps/tis/cli/fern/sdk-config.yml`
- [ ] its docs: copy `apps/linlin/docs`. The menu starts with Overview, API (with the playground
      and the spec), CLI and MCP, for every app. Add it to `apps/sunny/docs.html`
- [ ] the jobs `cli` and `docs` in `.github/workflows/<app>-cd.yml`: copy those of `linlin`

### 5. infra/monitoring, for every app (`infra_monitoring_main`)

- [ ] once it is online: its site, service, jobs and database, as in "A new app" of
      `infra/monitoring/README.md`
```

## Later

- **Go back to an older version**: Cloud Run → the service → Revisions → send it all the calls.
  Then revert the commit, or the next deploy brings it back. The registry keeps 3 versions.
- **Read the logs**: `gcloud run services logs read <service> --region europe-west1`, or Workers
  → the app → Logs for its public side.
- **It is slow after a pause**: that is the start of the container, then of the database (about
  half a second). `min_instance_count = 1` avoids the first, and is no longer free.
- **Remove an app**: `tofu destroy` in its root, then its entries in identity, then in cloud.
