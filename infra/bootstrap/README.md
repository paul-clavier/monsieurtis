# `infra/bootstrap`

What the other roots can't create for themselves, because they need it to run:

| File            | Purpose                                                                                   |
| --------------- | ----------------------------------------------------------------------------------------- |
| `google.tf`     | The Google Cloud project, its APIs, and the budget that warns by email                    |
| `github.tf`     | How GitHub Actions gets into Google, without a stored key                                 |
| `monitoring.tf` | Lets GitHub give Grafana's account the right to read metrics and logs, and Gemini's usage |
| `usage.tf`      | The costs that Google's budget publishes, for Grafana                                     |
| `registry.tf`   | Where the images of the apps go                                                           |
| `state.tf`      | The R2 bucket with the state of every root, and the only key that opens it                |

From scratch: [BOOTSTRAP.md](BOOTSTRAP.md).

## How it works

- **You apply it, from your computer.** Its rights are above those of GitHub, which can
  deploy but can't give itself more: it can't change who has access to the project, nor its
  billing.
- **GitHub has no Google key.** For each job, GitHub signs a token that says which repository
  and environment it runs for. Google accepts it for this repository (by id, as a name can be
  taken over) and for `production`, which only the `*_main` branches can use.
- **Its own state is in the bucket it creates.** Hence the two steps of the first run.

## Change it

```bash
eval "$(make tofu-login)" && gcloud auth application-default login
cd infra/bootstrap && tofu init && tofu apply
```

Then, if an output changed, copy it to 1Password and run `make sync-secrets`.

## Good practice

- **Add little.** A resource goes here only if another root can't run without it.
- **A new Google API** goes in `google_project_service`; the role GitHub needs for it goes in
  `google_project_iam_member.deployer`. Take the narrowest that works, never `owner` or
  `editor`.
- **The budget only warns.** Google doesn't stop at an amount. What bounds the bill is the
  `max_instances` of each service.
- **`prevent_destroy`** protects the project and the state. Remove it in a change of its own.
