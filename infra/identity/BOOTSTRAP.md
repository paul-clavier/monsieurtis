# Start `infra/identity` from nothing

After [cloud](../cloud/BOOTSTRAP.md), which creates its databases.

## 1. Mail

People reach us at `support@monsieurtis.com`, which `infra/cloud` forwards. To send, Kratos
uses [Resend](https://resend.com) (free, no card).

- [ ] Resend → Domains → add `monsieurtis.com`, and add the records it gives to Cloudflare's DNS,
      not proxied.
- [ ] A domain has one SPF record only, and Cloudflare has made one. Merge them there:
      `v=spf1 include:_spf.mx.cloudflare.net include:_spf.resend.com ~all`
- [ ] Resend → API keys → one that can only send, for this domain.

## 2. Google sign-in

In Google Cloud's console, project `monsieurtis-498621`:

- [ ] APIs & Services → OAuth consent screen: External, then **publish it**. Before that, only
      its test users can sign in.
- [ ] Credentials → OAuth client → Web application, with the redirect
      `https://login.monsieurtis.com/self-service/methods/oidc/callback/google`

## 3. Secrets

In the `MonsieurTis` vault, as for [bootstrap](../bootstrap/BOOTSTRAP.md#2-secrets). The first
three **must be the old ones if you restore the old databases**.

| Item                                | Value                                                    |
| ----------------------------------- | -------------------------------------------------------- |
| `ory.HYDRA_SYSTEM_SECRET`           | `openssl rand -base64 32`                                |
| `ory.KRATOS_COOKIE_SECRET`          | `openssl rand -base64 32`                                |
| `ory.KRATOS_CIPHER_SECRET`          | `openssl rand -hex 16` (32 characters, no more, no less) |
| `google.GOOGLE_OAUTH_CLIENT_ID`     | from step 2                                              |
| `google.GOOGLE_OAUTH_CLIENT_SECRET` | from step 2                                              |
| `resend.SMTP_CONNECTION_URI`        | `smtps://resend:<API key>@smtp.resend.com:465`           |

Then `make sync-secrets`.

## 4. Deploy

To put back old data, [restore](../cloud/README.md#restore-a-database) `kratos`, `hydra` and
`keto` first.

```bash
git push origin main:infra_identity_main
```

- [ ] `https://oauth.monsieurtis.com/.well-known/openid-configuration` has
      `"issuer": "https://oauth.monsieurtis.com"`
- [ ] `https://login.monsieurtis.com` shows the sign-in page

## 5. The owner

Unless you restored the old data, nobody has an account yet, so the owner has no rights.

1. Sign up at `https://login.monsieurtis.com/registration` with `owner_email`.
2. Change `setup_run` in `variables.tf`, and merge: the job runs again and gives the rights.
3. Ask for a password reset, to see that the mail arrives.
