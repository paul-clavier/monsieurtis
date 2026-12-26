# Start from nothing

Every account is gone, or you want a second copy of it all. Four parts, in this order:

1. this page: accounts, secrets, `infra/bootstrap`
2. [cloud](../cloud/BOOTSTRAP.md): the domain, databases and buckets
3. [identity](../identity/BOOTSTRAP.md): the sign-in
4. [the apps](#4-the-apps)

What can't be made again is the data and three secrets of the sign-in
(`HYDRA_SYSTEM_SECRET`, `KRATOS_CIPHER_SECRET`, `KRATOS_COOKIE_SECRET`). The data is in the
nightly dumps, **in the same Cloudflare account**: before you close an account, download them.

## 1. Accounts

Google Cloud and Neon belong to `tis.monsieurtis@gmail.com`. Cloudflare is on Paul's personal
account, with the domain.

- [ ] **Google Cloud**: add a payment method, which creates the billing account. The project
      is made by the code.
- [ ] **Cloudflare**: `monsieurtis.com` is active there. In R2, accept the free plan (it asks
      for a card). In Workers & Pages, open the page once, so that the account gets its
      `workers.dev` name.
- [ ] **Neon**: an organization on the free plan, and an API key of the organization.
- [ ] **1Password**: a vault named `MonsieurTis`.
- [ ] **GitHub**: the repository, with an environment `production` that only the branches
      `infra_*_main` and `app_*_main` can use.

**Cloudflare's token** (My profile → API tokens → custom), for this account and this zone:

| Account                       | Zone                      |
| ----------------------------- | ------------------------- |
| Workers Scripts: Edit         | Zone: Read                |
| Workers R2 Storage: Edit      | DNS: Edit                 |
| Account API Tokens: Edit      | Zone Settings: Edit       |
| Email Routing Addresses: Edit | Workers Routes: Edit      |
|                               | Email Routing Rules: Edit |
|                               | Zone WAF: Edit            |

## 2. Secrets

One item per secret in the `MonsieurTis` vault, of the type Password, with the value in
`password`. GitHub's secret `FOO` is the item named `FOO`, or that ends with `.FOO`: the end
must be unique in the vault.

| Item                                             | Value                                   |
| ------------------------------------------------ | --------------------------------------- |
| `cloudflare.CLOUDFLARE_TOFU_TOKEN`               | the token above                         |
| `cloudflare.CLOUDFLARE_ACCOUNT_ID`               | on the overview of the domain           |
| `cloudflare.CLOUDFLARE_ZONE_ID`                  | on the same page                        |
| `neon.NEON_TOFU_API_KEY`                         | the key of the organization             |
| `neon.NEON_ORG_ID`                               | in the organization's settings, `org-…` |
| `google.GOOGLE_BILLING_ACCOUNT`                  | `gcloud billing accounts list`          |
| `cloudflare.r2.tofu-state.AWS_ACCESS_KEY_ID`     | in the next step                        |
| `cloudflare.r2.tofu-state.AWS_SECRET_ACCESS_KEY` | in the next step                        |
| `google.GOOGLE_WORKLOAD_IDENTITY_PROVIDER`       | in the next step                        |
| `google.GOOGLE_DEPLOYER`                         | in the next step                        |

Those of the sign-in are in [identity's page](../identity/BOOTSTRAP.md).

## 3. Apply it

```bash
mise install                              # tofu, gcloud, op…
gcloud auth application-default login     # as tis.monsieurtis@gmail.com
eval "$(op signin)"

cd infra/bootstrap
secret() { op read "op://MonsieurTis/$1/password"; }
export CLOUDFLARE_API_TOKEN=$(secret cloudflare.CLOUDFLARE_TOFU_TOKEN)
export TF_VAR_cloudflare_account_id=$(secret cloudflare.CLOUDFLARE_ACCOUNT_ID)
export TF_VAR_billing_account=$(secret google.GOOGLE_BILLING_ACCOUNT)
```

The bucket of the state isn't there yet, so the state starts on this computer:

```bash
printf 'terraform {\n  backend "local" {}\n}\n' > local_override.tf   # ignored by git
tofu init
tofu import google_project.this monsieurtis-498621   # only if the project exists already
tofu apply
```

If Google says that an API is not enabled, wait a minute and apply again. A project id is
unique in the world and never given twice: if the project is gone, choose another id here, in
the variables of the other roots and in `.github/workflows/publish-image.yml`.

Copy the four outputs to the items above (`tofu output -raw <name>`), then move the state
into the bucket and remove what is left of it here:

```bash
rm local_override.tf
eval "$(cd ../.. && make tofu-login)"     # once identity's secrets are in the vault too
tofu init -migrate-state
tofu plan                                 # no changes
rm terraform.tfstate*
```

Last, give the secrets to GitHub:

```bash
make sync-secrets
```

Now [cloud](../cloud/BOOTSTRAP.md), then [identity](../identity/BOOTSTRAP.md).

## 4. The apps

One pull request from `main` to each of `app_linlin_main`, `app_tis_main`, `app_kuma_main`,
`app_ennies_main`,
`app_hawkeye_main` and `app_sunny_main`, in any order. The first time, create the branch from `main` instead.

To put data back, first restore it as in [cloud's README](../cloud/README.md#restore-a-database),
before the app's first deploy.

- [ ] `https://monsieurtis.com`, `https://kuma.monsieurtis.com` and
      `https://linlin.monsieurtis.com` open
- [ ] you can sign in to Linlin
- [ ] `https://kuma.monsieurtis.com/webhooks/x` answers with an error of the gateway, not with
      the site
- [ ] `https://kuma.monsieurtis.com/sessions` answers 401
