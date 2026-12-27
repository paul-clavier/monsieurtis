# Set up `infra/monitoring`

After [bootstrap](../bootstrap/BOOTSTRAP.md) and the apps.

### 1. Google's side

GitHub makes the account that Grafana reads with, but `infra/bootstrap` must first let it. If
that was applied before its `monitoring.tf` was there, apply it once more, from your computer:
GitHub can't give itself a right.

```bash
eval "$(make tofu-login)" && gcloud auth application-default login
cd infra/bootstrap && tofu init && tofu apply
```

The project of the Gemini keys isn't made by the code: AI Studio makes it with the first key.
Its id goes in `gemini_project_id`, in the `variables.tf` of `infra/bootstrap` and of this root.

### 2. Grafana Cloud

- [ ] Sign up on [grafana.com](https://grafana.com/auth/sign-up/create-user), without a card,
      and create a stack in an EU region, named `monsieurtis`. If the name is taken, put yours
      in `var.grafana_cloud_stack_slug`. A new account may start with a trial of the paid plan:
      let it end.
- [ ] Security → Access Policies: a policy `opentofu`, for the **whole organization**, with the
      scopes `accesspolicies:read`, `accesspolicies:write`, `accesspolicies:delete`,
      `stacks:read`, `stack-service-accounts:write`, `stack-plugins:read`,
      `stack-plugins:write` and `stack-plugins:delete`. Add a token to it.
- [ ] 1Password: the token, in `grafana.cloud.GRAFANA_CLOUD_ACCESS_POLICY_TOFU_TOKEN`, then `make sync-secrets`.

### 3. Neon and Modal

Optional: a provider without a key is left out.

- [ ] Neon, organization → Settings → API keys: one **project-scoped** key per project, named
      `usage`. An organization key could delete every database.
- [ ] Modal, [Settings → API tokens](https://modal.com/settings/tokens): a new token.
- [ ] 1Password, then `make sync-secrets`:
      `neon.NEON_IDENTITY_TELEMETRY`, `neon.NEON_KUMA_TELEMETRY_KEY`, `neon.NEON_LINLIN_TELEMETRY`,
      `neon.NEON_HAWKEYE_TELEMETRY`,
      `modal.MODAL_TELEMETRY_KEY` and `modal.MODAL_TELEMETRY_SECRET`.

A new app with a database also goes in `neon_projects` (`variables.tf`) and in
`TF_VAR_neon_usage_keys` (`tofu-cd.yml`).

### 4. Deploy

Create the branch from `main`. Later, it only takes pull requests.

```bash
git push origin origin/main:refs/heads/infra_monitoring_main
```

- [ ] the "Uptime and performance" dashboard shows calls. If it is empty, the key doesn't work
- [ ] the sites are up, after 10 minutes
- [ ] Alerting → Contact points → `monsieurtis-email` → Test: the email arrives
