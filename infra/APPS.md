# Integrating an app into the infra

How an app under `apps/<app>` gets onto the cluster, and who owns what. This
is the reference behind the jurisprudence entry "App landing zones"
(`.claude/rules/jurisprudence.md`). Follow it for every new app; deviations
are a jurisprudence change, not a one-off.

## The model: three owners, one direction

```
infra/cloud      ──►  landing zone   (namespace, buckets, platform-* Secrets, subdomains)
infra/identity   ──►  identity       (OIDC client, access groups)
apps/<app>/chart ──►  the app        (workloads, routes, database, app Secrets)
```

- **Infra provisions, apps consume.** Infra never renders an app's workloads;
  an app never creates cloud resources or reaches into another namespace.
- **The handoff is a Kubernetes Secret, not CI.** Anything infra creates for
  an app (credentials, endpoints) is written by OpenTofu as a `platform-*`
  Secret in the app namespace. The chart mounts it by name. Infra credentials
  never transit through GitHub secrets or Helm values, so they can be rotated
  by `tofu apply` alone.
- **Infra lands first.** An app's first deploy needs its landing zone
  applied. The app CD deliberately omits `--create-namespace`, so a missing
  landing zone fails loudly instead of half-installing.

## Decision rule: where does a resource go?

Ask in order, stop at the first yes:

1. **Is it a cloud/account resource or a shared platform service?**
   (bucket, DNS record, tunnel route, firewall rule, operator, ingress
   controller) → **OpenTofu, `infra/cloud`.**
2. **Is it identity?** (OAuth client, redirect URIs, who may log in) →
   **OpenTofu, `infra/identity`.**
3. **Can Kubernetes express it inside the app's namespace?** (Deployment,
   Service, IngressRoute, CNPG `Cluster`, CronJob, app Secret) → **the app's
   Helm chart.**

Corollary: an app's database is a CNPG `Cluster` in its chart (the operator is
platform), but its object storage is a Civo bucket in `infra/cloud` (Civo is
not reachable from Kubernetes).

## Resource map

| Resource                      | Owner          | Where                                      | Name                                                         |
| ----------------------------- | -------------- | ------------------------------------------ | ------------------------------------------------------------ |
| Namespace                     | infra/cloud    | `var.apps` → `apps.tf`                     | `<app>`                                                      |
| Object Store bucket(s)        | infra/cloud    | `var.apps[<app>].buckets`                  | `<app>-<name>`                                               |
| Object Store credential       | infra/cloud    | `apps.tf` (one per app)                    | Secret `platform-object-store`                               |
| Database backup prefix        | infra/cloud    | `var.apps[<app>].db_backup`                | `s3://<db_backup_bucket>/<app>`, Secret `platform-db-backup` |
| Public hostnames              | infra/cloud    | `var.subdomains` (Cloudflare tunnel CNAME) | `<app>`, `api-<app>`                                         |
| Shared Traefik middlewares    | infra/cloud    | `platform.tf` (namespace `traefik`)        | `traefik/<name>`, e.g. `ratelimit`                           |
| OAuth client                  | infra/identity | `var.registered_apps`                      | client id `<app>`                                            |
| Access group                  | infra/identity | `var.user_groups`                          | `<app>_user`                                                 |
| Workloads, Services, routes   | app chart      | `apps/<app>/chart/templates`               | `<app>-<component>`                                          |
| Database                      | app chart      | CNPG `Cluster`                             | `<release>-db`                                               |
| Database backup schedule      | app chart      | CNPG `ScheduledBackup`, `retentionPolicy`  | `<release>-db-daily`                                         |
| App-owned secrets (3rd-party) | app chart + CI | GitHub env secret → `server.secretEnv`     | `<APP>_<NAME>`                                               |
| Images                        | app CD         | ghcr                                       | `<app>-<component>:<sha>`                                    |
| Release branch                | app CD         | `.github/workflows/<app>-cd.yml`           | `app_<app>_main`                                             |

The **app id** (`<app>`) is the single key tying it all together: lowercase,
`^[a-z][a-z0-9-]{1,30}$`, and identical across namespace, Helm release,
buckets, OAuth client and hostnames.

## Secrets: which path?

| The secret is…                                 | Path                                                                                   |
| ---------------------------------------------- | -------------------------------------------------------------------------------------- |
| Created by infra (bucket keys, endpoints)      | OpenTofu writes `platform-<thing>` in the app namespace; chart uses `envFrom`.         |
| Generated in-cluster (DB password)             | The operator writes it (CNPG `<release>-db-app`); chart uses `secretKeyRef`.           |
| Issued by a third party (API key, webhook key) | GitHub `production` env secret `<APP>_<NAME>` → CD writes a values file → `secretEnv`. |

Never put a secret in `values.yaml` or pass it with `--set`.

## Template: adding a new app

Copy, replace `<app>`, tick as you go. Each infra step is its own PR,
merged and applied (push to the `infra_*_main` branch) before the next layer.

```md
### Landing zone — infra/cloud (apply first)

- [ ] `var.apps`: add `<app> = { buckets = [...], db_backup = true }` (buckets empty if none; `db_backup` if it has a database)
- [ ] `var.subdomains`: add `<app>` (and `api-<app>` if the API is exposed directly)
- [ ] push to `infra_cloud_main`; check `kubectl get secret -n <app>`

### Identity — infra/identity (only if users log in)

- [ ] `var.registered_apps`: `<app>` with type, redirect_uris, post_logout_redirect_uris
- [ ] `var.user_groups`: `<app>_user = { apps = ["<app>"] }` if gated
- [ ] push to `infra_identity_main`

### App — apps/<app>

- [ ] scaffold the workspace (see the `bootstrap-new-app` skill)
- [ ] `chart/`: start from `apps/linlin/chart`; mount `platform-*` Secrets by name,
      bucket names as plain env (`<app>-<name>`)
- [ ] `.github/workflows/<app>-cd.yml`: start from `linlin-cd.yml`
      (no `--create-namespace`, `--atomic`, concurrency group per app)
- [ ] third-party secrets only: add `<APP>_<NAME>` to the `production` environment
- [ ] create `app_<app>_main` and push to deploy
```

## Lifecycle

- **Rotating object store keys:** taint or replace the credential
  (`tofu apply -replace='civo_object_store_credential.app["<app>"]'`), then
  `kubectl rollout restart deploy -n <app>`. Pods read env at start, so a
  rotated Secret is not picked up until restart.
- **Database backups:** the chart's `postgres.backup` sets a daily
  `ScheduledBackup` plus continuous WAL archiving, kept for `retention`
  (point-in-time restore within that window). To restore, create a new CNPG
  `Cluster` with `bootstrap.recovery` from the same `barmanObjectStore`
  (`serverName: <release>-db`). Check with
  `kubectl get backups -n <app>` and the Cluster's `ContinuousArchiving`
  condition.
- **Removing an app:** `helm uninstall` first, then remove it from
  `var.apps`. That **destroys its buckets and data**: back them up first.
  Remove its subdomains and identity entries in the same sweep.
- **Renaming an app:** treat as remove + add. Ids are baked into bucket and
  DNS names that cannot be renamed in place.

## Where this is heading

Directions to converge to, so new work does not move away from them:

- **One app manifest.** `var.subdomains` and `infra/identity`'s
  `registered_apps` should eventually derive from the same per-app entry as
  `var.apps`, so adding an app is one block, not three.
- **Confidential OAuth clients in the landing zone.** Today
  `hydra-client-<id>` lands in the `identity` namespace, where apps cannot
  mount it. When the first confidential app arrives, deliver it as
  `platform-oidc-client` in the app namespace instead.
- **Guardrails per namespace.** `ResourceQuota`/`LimitRange` and a default
  `NetworkPolicy` belong in the landing zone, so one app cannot starve or
  reach another.
- **Backups.** CNPG backups land in the platform bucket `db_backup_bucket`
  (one `<app>/` prefix each). Civo binds a bucket to one credential, so apps
  share the backup key and could read each other's backups; split into one
  backup bucket per app if that starts to matter. App buckets (photos, …) are
  not replicated yet.
- **Third-party secrets.** If they multiply, replace the CI → values-file path
  with an in-cluster secret store (e.g. External Secrets) fed from
  1Password, keeping the same `envFrom` contract for charts.
