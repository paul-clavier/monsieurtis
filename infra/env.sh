#!/usr/bin/env bash
# Prints what OpenTofu needs to run a root from this computer, read from
# 1Password. Use it with: eval "$(infra/env.sh)"
set -euo pipefail

secret() { op read "op://MonsieurTis/$1/password"; }
put() { printf 'export %s=%q\n' "$1" "$2"; }

account=$(secret cloudflare.CLOUDFLARE_ACCOUNT_ID)

# State
put AWS_ENDPOINT_URL_S3 "https://$account.r2.cloudflarestorage.com"
put AWS_ACCESS_KEY_ID "$(secret cloudflare.r2.tofu-state.AWS_ACCESS_KEY_ID)"
put AWS_SECRET_ACCESS_KEY "$(secret cloudflare.r2.tofu-state.AWS_SECRET_ACCESS_KEY)"

# Providers. Google's is your own sign-in: gcloud auth application-default login
put CLOUDFLARE_API_TOKEN "$(secret cloudflare.CLOUDFLARE_TOFU_TOKEN)"
put NEON_API_KEY "$(secret neon.NEON_TOFU_API_KEY)"

# Variables. A root ignores those it doesn't declare.
put TF_VAR_cloudflare_account_id "$account"
put TF_VAR_cloudflare_zone_id "$(secret cloudflare.CLOUDFLARE_ZONE_ID)"
put TF_VAR_neon_org_id "$(secret neon.NEON_ORG_ID)"
put TF_VAR_billing_account "$(secret google.GOOGLE_BILLING_ACCOUNT)"
put TF_VAR_kratos_cookie_secret "$(secret ory.KRATOS_COOKIE_SECRET)"
put TF_VAR_kratos_cipher_secret "$(secret ory.KRATOS_CIPHER_SECRET)"
put TF_VAR_hydra_system_secret "$(secret ory.HYDRA_SYSTEM_SECRET)"
put TF_VAR_google_oauth_client_id "$(secret google.GOOGLE_OAUTH_CLIENT_ID)"
put TF_VAR_google_oauth_client_secret "$(secret google.GOOGLE_OAUTH_CLIENT_SECRET)"
put TF_VAR_smtp_connection_uri "$(secret resend.SMTP_CONNECTION_URI)"
put TF_VAR_grafana_cloud_access_policy_token "$(secret grafana.cloud.GRAFANA_CLOUD_ACCESS_POLICY_TOFU_TOKEN)"
