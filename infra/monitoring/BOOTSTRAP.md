# Set up `infra/monitoring`

After [bootstrap](../bootstrap/BOOTSTRAP.md) and the apps.

### 1. Google's side

`infra/bootstrap` makes the account that Grafana reads with. If it was applied before
`monitoring.tf` was there, apply it again, from your computer:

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

### 3. Deploy

Create the branch from `main`. Later, it only takes pull requests.

```bash
git push origin origin/main:refs/heads/infra_monitoring_main
```

- [ ] the "MonsieurTis overview" dashboard shows calls. If it is empty, the key doesn't work
- [ ] the three sites are up, after 10 minutes
- [ ] Alerting → Contact points → `monsieurtis-email` → Test: the email arrives
