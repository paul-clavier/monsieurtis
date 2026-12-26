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

### 3. Modal

Without it, everything works but Modal's costs.

- [ ] [Settings → API tokens](https://modal.com/settings/tokens): a new token.
- [ ] 1Password: its id in `modal.MODAL_USAGE_TOKEN_ID`, its secret in
      `modal.MODAL_USAGE_TOKEN_SECRET`, then `make sync-secrets`.

### 4. Deploy

Neon's keys come from `infra/cloud`: deploy it first.

Create the branch from `main`. Later, it only takes pull requests.

```bash
git push origin origin/main:refs/heads/infra_monitoring_main
```

- [ ] the "MonsieurTis overview" dashboard shows calls. If it is empty, the key doesn't work
- [ ] the three sites are up, after 10 minutes
- [ ] Alerting → Contact points → `monsieurtis-email` → Test: the email arrives
