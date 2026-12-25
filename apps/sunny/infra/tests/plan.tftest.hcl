# Plans with made up providers: no account, no secret.
mock_provider "cloudflare" {}

variables {
  cloudflare_account_id = "account"
  cloudflare_zone_id    = "zone"
}

run "plan" {
  command = plan
}
