# Plans with made up providers: no account, no secret.
mock_provider "google" {
  alias = "in_project"
}
mock_provider "google" {
  mock_resource "google_service_account" {
    defaults = {
      name   = "projects/monsieurtis-498621/serviceAccounts/github-deployer@monsieurtis-498621.iam.gserviceaccount.com"
      email  = "github-deployer@monsieurtis-498621.iam.gserviceaccount.com"
      member = "serviceAccount:github-deployer@monsieurtis-498621.iam.gserviceaccount.com"
    }
  }
}
mock_provider "cloudflare" {
  mock_data "cloudflare_account_api_token_permission_groups_list" {
    defaults = { result = [{ id = "1", name = "Workers R2 Storage Bucket Item Write", scopes = [], category = "other", is_selectable = true }] }
  }
}

variables {
  billing_account       = "000000-000000-000000"
  cloudflare_account_id = "account"
}

run "plan" {
  command = plan
}
