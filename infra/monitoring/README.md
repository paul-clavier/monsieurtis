# `infra/monitoring`

Alerts by email, uptime checks and two dashboards, on the free plan of Grafana Cloud. Only one
small job of it runs on our side, for the usage.

| File                   | Purpose                                                                |
| ---------------------- | ---------------------------------------------------------------------- |
| `google.tf`            | Lets Grafana read the metrics and logs of Google Cloud, where they are |
| `uptime.tf`            | Opens the sites from outside, every 5 minutes                          |
| `alerts.tf`            | What is worth an email                                                 |
| `usage.tf`             | The costs and free plans of Google, Neon and Modal, every 6 hours      |
| `dashboards.tf`        | What both dashboards share: names, colors, and how a chart draws       |
| `dashboard-uptime.tf`  | "Uptime and performance"                                               |
| `dashboard-billing.tf` | "Billing"                                                              |
| `grafana-cloud.tf`     | The Grafana Cloud stack, and the credentials this root manages it with |

From scratch: [BOOTSTRAP.md](BOOTSTRAP.md).

## How it works

- **Metrics and logs stay at Google.** Cloud Run writes them there for free, and keeps the logs
  30 days. Grafana reads them when it needs them, with an account that can do only that.
- **A service is watched by what it answers**, not by calling it. A check every 5 minutes would
  keep it and its database awake all month: the sign-in has 66 free hours, a Neon project 100.
  `var.uptime_checks` refuses such an address.
- **The databases are watched by their backups**: if one can't be read at night, its backup
  fails, or is missing.

## What it doesn't see

- A service that is broken while nobody uses it: the alert comes with the first visitors.
- Google's costs by service: the budget only gives a total, a few hours late. They are in its
  console, under Billing.
- Neon's exact numbers: those it gives on the free plan are approximate.
- The tokens that Gemini writes: Google only counts those that it reads. Nor who asked, if two
  apps have a key of the same project.
- Kuma's sandboxes on Modal apart from its server: they are one app.
- Errors on the pages themselves, and what an app logs without failing.

## Costs and usage

The job `usage` (`usage/collect.py`) asks each provider and sends the numbers to Grafana. One
that can't be read fails the job, which sends an email.

- **Google**: the total of the month, that its budget publishes (`infra/bootstrap/usage.tf`).
- **Neon**: compute, traffic and storage of each project, with a key for that project only
  (made by hand: Neon doesn't let the CI make one). Past the free plan, Neon stops the database.
- **Modal**: what is used, by app and for its models (inference), and what is billed once the
  credits are taken off. Its docs keep the report by app for paid plans. If it stops
  answering, only these numbers are missing: look at the logs of the job.

Gemini doesn't go through the job. Google counts the requests and the tokens of its free tier in
the project of the keys (`gemini_project_id`), and Grafana reads them there.

The free limits are at the top of `collect.py`: change them there with the plans.

## Read the logs

At the bottom of "Uptime and performance": every service and job, with a menu for the app and one for the
level. To search, Grafana → Explore → "Google logs", with Google's
[query language](https://docs.cloud.google.com/logging/docs/view/logging-query-language):

```
resource.labels.service_name="linlin-server" "timeout"
```

The logs of the Workers, that send visitors to the services, stay at Cloudflare for 7 days:
Workers → the app → Observability.

## Change it

Open a pull request to `main`, then one from `main` to `infra_monitoring_main`: `tofu-cd.yml`
applies it. What is changed in Grafana's own pages is lost at the next one.

- **A new app**: its service, jobs, backups and logs are already read, under Google's names. By hand,
  once it is online:

    | It has…    | Add it to…                                                                                                                                                |
    | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
    | a site     | `uptime_checks` (`variables.tf`), `site_names` (`dashboard-uptime.tf`)                                                                                    |
    | a service  | `services` (`dashboards.tf`), `log_menus` (`dashboard-uptime.tf`)                                                                                         |
    | jobs       | the names of the "Jobs" panel (`dashboard-uptime.tf`)                                                                                                     |
    | a database | the names of "Last backup" (`dashboard-uptime.tf`) and of the Neon table (`dashboard-billing.tf`), and its Neon key: [BOOTSTRAP.md](BOOTSTRAP.md), step 3 |

    A backup that isn't every night also needs its own rule in `alerts.tf`, and its delay in "Last backup".

- **Change the Google key**: `tofu apply -replace=google_service_account_key.grafana`.

## Stay on the free plan

- **Uptime checks**: 100,000 a month, and each address takes 9,000.
- **Reading Google's metrics**: a million series a month. This is why its rules run every 15
  minutes, and why the dashboards don't refresh by themselves.
- **Never move the stack to Grafana's Pro plan**, and give it no card.
