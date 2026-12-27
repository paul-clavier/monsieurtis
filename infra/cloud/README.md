# `infra/cloud`

The domain, its mail, and what each app finds ready before its first deploy.

| File            | Purpose                                                                              |
| --------------- | ------------------------------------------------------------------------------------ |
| `apps.tf`       | A landing zone per app of `var.apps`, with `modules/landing-zone`                    |
| `cloudflare.tf` | The security settings of the domain, its rate limit, and the mail that arrives there |
| `backup/`       | The image that dumps the databases every night                                       |

From scratch: [BOOTSTRAP.md](BOOTSTRAP.md). What belongs here or elsewhere: [APPS.md](../APPS.md).

## Landing zones

An entry of `var.apps` gives an app:

- a **service account** that can only read the app's own secrets
- its **databases**, in a Neon project of its own: the free hours are per project, and an app
  can't reach the data of another
- if it asks for it, a second address for a role that only reads (`reader`): the app's migration
  makes the role, and says what it can read
- its **R2 bucket**, with a key that opens this bucket only
- the **addresses and keys**, in Secret Manager, as `<app>-<ENV_NAME>`
- a **dump of its databases** each night at 03:00 UTC, in `dbBackup/` of its bucket, kept 7 days.
  `backup` changes it: Hawkeye is dumped on Mondays, and kept 28 days

An app with databases must have a bucket, so that every database has a backup. A mistake noticed
after 7 days can't be undone.

## Change it

Open a pull request to `main`, then one from `main` to `infra_cloud_main`: `tofu-cd.yml`
applies it.

**Change an app's keys.** A database's password: reset it in Neon. A bucket's key:
`tofu apply -replace='module.landing_zone["<app>"].cloudflare_account_token.bucket[0]'`. In
both cases, add 1 to the app's `credentials_version` to have them written again, then deploy
the app again.

**Remove an app.** Destroy its own root first. Its database and bucket refuse to be destroyed
(`prevent_destroy`): that takes a change of its own, once you have a copy of the data.

## Restore a database

The dumps are for the day Neon is gone, or for a mistake older than its 6 hours of history.

```bash
eval "$(make tofu-login)"
gcloud secrets versions access latest --secret linlin-DATABASE_URL   # where it goes
# Download dbBackup/linlin/<date>.dump from the bucket (Cloudflare → R2 → linlin), then:
pg_restore --no-owner --dbname "<address>" <date>.dump
```

Into an empty database. To check a backup, restore it in a Neon branch.

## Good practice

- **Never a hostname here.** They are with the app that answers, in its `edge` module.
- **A secret is written once**, by whoever creates it, to Secret Manager. It never goes through
  GitHub or an output, and `secret_data_wo` keeps it out of the state. Two are in the state all
  the same, as the providers leave no choice: the buckets' keys, and the password between the
  edge and the sign-in. Treat the state's bucket as a secret.
- **Neon's provider is in beta**: an exact version, and its changelog before a new one.
- **Watch the free limits**: for a Neon project, 100 compute hours and 5 GB read a month, and 1 GB
  of data; 10 GB for R2. A backup reads the whole database. A database that is called every few minutes never sleeps, and uses up its hours.
