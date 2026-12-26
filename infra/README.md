# Infra

Everything runs on services that cost nothing while nobody uses them, and all of it is
described here with [OpenTofu](https://opentofu.org).

```
                       Cloudflare
   browser ──►  a Worker per app ──► its site's files
                       │
                       └─ /api … ──► Cloud Run ──► Neon (Postgres)
                                        │   ▲
                                        │   └── Cloud Tasks (work for later)
                                        └─────► R2 (files, nightly backups)
```

| Folder                     | Holds                                                             | Applied by                           |
| -------------------------- | ----------------------------------------------------------------- | ------------------------------------ |
| [`bootstrap`](bootstrap)   | What the rest needs first: Google project, state, GitHub's access | You, by hand                         |
| [`cloud`](cloud)           | The domain, its mail, and a landing zone per app                  | A merge into `infra_cloud_main`      |
| [`identity`](identity)     | The sign-in: `login.` and `oauth.monsieurtis.com`                 | A merge into `infra_identity_main`   |
| [`monitoring`](monitoring) | Alerts, uptime checks and a dashboard, on Grafana Cloud           | A merge into `infra_monitoring_main` |
| `apps/<app>/infra`         | An app's service, site and hostnames                              | A merge into `app_<app>_main`        |
| [`modules`](modules)       | What they share: `landing-zone`, `service`, `edge`                | Never alone                          |

- **To start again from nothing**: [bootstrap/BOOTSTRAP.md](bootstrap/BOOTSTRAP.md), then
  cloud, identity, the apps, and monitoring.
- **To add an app**: [APPS.md](APPS.md).

## Day to day

```bash
make tofu-test                 # every root, against made up providers: no account needed
eval "$(make tofu-login)"      # credentials for this terminal, from 1Password
gcloud auth application-default login   # once: Google's part
cd infra/cloud && tofu init && TF_VAR_image_tag=<deployed commit> tofu plan
```

Apply through a merge, not from here: the workflow is the only one that builds the images,
and its log keeps the plan.
