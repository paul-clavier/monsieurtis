# Infra

How to create or change infrastructure. The reasons are in `infra/README.md`, `infra/APPS.md`
and the README of each root: read the one you are about to change.

## Where a resource goes

The first yes wins:

1. Needed before any other root can run → `infra/bootstrap` (applied by hand, by the user)
2. Holds data or a key to it → `infra/cloud`: an entry of `var.apps`, not a new resource
3. Says who can sign in or use an app → `infra/identity/variables.tf`
4. Serves one app (service, site, hostname, queue, schedule) → `apps/<app>/infra`
5. Would be the same in a second root → a module in `infra/modules`

## Which resource for which need

| Need                                    | Use                                                                                   | Not                                        |
| --------------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------ |
| An HTTP server                          | `infra/modules/service`                                                               | a `google_cloud_run_v2_service` of its own |
| A site, a hostname, a path to a service | `infra/modules/edge`                                                                  | a DNS record, a container with nginx       |
| Postgres                                | `databases` in `var.apps`                                                             | a project made in Neon's console           |
| Files                                   | `bucket` in `var.apps`                                                                | a bucket shared by two apps                |
| Work for later, retries                 | `@monsieurtis/task-queue` in the code, a `google_cloud_tasks_queue` in the app's root | a timer in the server                      |
| Something every night                   | `infra/modules/job`, or a schedule that calls the service                             | a server that never sleeps                 |
| To watch an app                         | an entry in `infra/monitoring`, for every app                                         | a dashboard or an alert made in Grafana    |
| A migration                             | `migrate_image` of the `service` module                                               | a migration when the server starts         |

## Rules

- **App code names no provider.** No Cloud Run, Cloud Tasks, Neon or R2 in `apps/*` outside of
  `apps/*/infra`. A new need gets an interface in `lib/packages`, chosen by a URL in the
  environment, with a driver that works on a laptop.
- **Everything is in OpenTofu.** What only a console can do is written in a `BOOTSTRAP.md`.
- **Never `tofu apply` or `tofu destroy`** unless the user asks: a merge into a `*_main` branch
  deploys. Never push to one yourself: merge a pull request, as in `shipping.md`.
- **Never read another root's state.** Names follow the app's id: build them.
- **Secrets**: Secret Manager through `secret_data_wo`, `ephemeral` variables, no output, nothing
  in `env`. One secret, one name: `<app>-<ENV_NAME>`.
- **Rights**: a service runs as its app's account, with rights on its own resources, never on the
  project. GitHub's are in `infra/bootstrap/github.tf`.
- **Data**: `prevent_destroy` on what holds it. A plan that destroys or replaces a database,
  a bucket or the project is stopped, and shown to the user.
- **Cost**: `max_instance_count` on every service, no `min_instance_count` without the user's
  agreement, nothing that is paid by the hour.
- **Versions**: providers by `~>` (an exact one for a beta), images by the commit, actions by
  their SHA. After a provider changes: `make tofu-lock`.
- **The first call matters**: measure the start of a container before you add to it.

## Before you say it is done

A new app, or a new site, service, job or database of one, is in `infra/monitoring` too ("A new app"
in its README), without being asked. An app that isn't watched isn't finished.

`make tofu-test` passes, and `tests/plan.tftest.hcl` covers what must stay true. If a resource, a
variable or a step by hand changed, so did the README or the `BOOTSTRAP.md` of the root.
