# `infra/monitoring`

Alerts by email, uptime checks and a dashboard, on the free plan of Grafana Cloud. Nothing of
it runs on our side.

| File               | Purpose                                                                |
| ------------------ | ---------------------------------------------------------------------- |
| `google.tf`        | Lets Grafana read the metrics and logs of Google Cloud, where they are |
| `uptime.tf`        | Opens the sites from outside, every 5 minutes                          |
| `alerts.tf`        | What is worth an email                                                 |
| `dashboard.tf`     | The "MonsieurTis overview" dashboard                                   |
| `grafana-cloud.tf` | The Grafana Cloud stack, and the credentials this root manages it with |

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
- The compute hours of Neon: look at them in its console.
- Errors on the pages themselves, and what an app logs without failing.

## Read the logs

At the bottom of the dashboard: every service and job, with a menu for the app and one for the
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

- **A new app**: its service, jobs, backups and logs are already there. Add its site to
  `var.uptime_checks` once it is online, and its name to `log_menus` in `dashboard.tf`.
- **Change the Google key**: `tofu apply -replace=google_service_account_key.grafana`.

## Stay on the free plan

- **Uptime checks**: 100,000 a month, and each address takes 9,000.
- **Reading Google's metrics**: a million series a month. This is why its rules run every 15
  minutes, and why the dashboard doesn't refresh by itself.
- **Never move the stack to Grafana's Pro plan**, and give it no card.
