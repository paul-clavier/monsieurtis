# Jurisprudence

This file states all technical decisions that have been made inside the repo. They should be followed strictly (unless told) for future developments. Any conflict should lead to ask for user feedback for clarification. They are known as "jurisprudence", the french name for "case law".

# Infra

1. Managed services that sleep v a cluster
   Apps run on Cloud Run, their sites on Cloudflare Workers, their data on Neon and R2: nothing is paid while nobody uses it. A cluster costs the same with no visitor, and has to be kept up to date. The cost is a slower first call after a pause, and no work between two calls.
   Example: `infra/README.md`

2. OpenTofu for everything, one root per app
   An app is deployed by OpenTofu too, from its own root (`apps/<app>/infra`, its own state), when `main` is merged into `app_<app>_main`. So a deploy can't change the platform or another app. What roots share is in `infra/modules`.
   Example: `apps/linlin/infra`, `.github/workflows/linlin-cd.yml`

3. App landing zones: infra provisions, apps consume through Secret Manager
   Each app has an entry in `infra/cloud` (`var.apps`): its account, its databases, its bucket. Their keys are written to Secret Manager as `<app>-<ENV_NAME>`, and the app's root asks for them by name. They never go through GitHub, an output or another root's state. Infra is applied before the app's first deploy. Full rules and new-app checklist: `infra/APPS.md`.
   Example: `infra/modules/landing-zone`, `apps/linlin/infra/main.tf`

4. App code doesn't know its platform
   Like Docker does for a server, an interface stands between an app and each service it uses: Postgres, the S3 API, `@monsieurtis/task-queue`. The environment chooses the implementation, and one of them works on a laptop. Only `apps/<app>/infra` names a provider.
   Example: `lib/packages/task-queue`, `apps/kuma/services/gateway/src/infrastructure/task-queue`

5. Migrations are a job v a step of the server's start
   A server that sleeps starts often, and each start is a user who waits. Migrations run once, before the new version gets a call, and stop the deploy if they fail.
   Example: `infra/modules/service/main.tf`
