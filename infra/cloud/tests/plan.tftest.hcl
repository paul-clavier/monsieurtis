# Plans with made up providers: no account, no secret.
mock_provider "google" {
  mock_resource "google_service_account" {
    defaults = {
      email  = "app@monsieurtis-498621.iam.gserviceaccount.com"
      member = "serviceAccount:app@monsieurtis-498621.iam.gserviceaccount.com"
    }
  }
}
mock_provider "neon" {}
mock_provider "cloudflare" {
  mock_data "cloudflare_account_api_token_permission_groups_list" {
    defaults = { result = [{ id = "1", name = "Workers R2 Storage Bucket Item Write", scopes = [], category = "other", is_selectable = true }] }
  }
}

variables {
  image_tag             = "abc"
  neon_org_id           = "org"
  cloudflare_account_id = "account"
  cloudflare_zone_id    = "00000000000000000000000000000000"
}

run "plan" {
  command = plan
}

run "refuses_a_database_without_backup" {
  command = plan
  variables {
    apps = { demo = { databases = { demo = "DATABASE_URL" } } }
  }
  expect_failures = [var.apps]
}

run "reads_hawkeye_once_a_week" {
  command = plan

  # Every night, it would go past what Neon lets out in a month.
  assert {
    condition     = module.landing_zone["hawkeye"].backup_schedule == "0 3 * * 1"
    error_message = "A dump of Hawkeye reads 270 MB."
  }
  assert {
    condition     = module.landing_zone["linlin"].backup_schedule == "0 3 * * *"
    error_message = "The other apps are backed up every night."
  }
}

run "refuses_a_reader_without_its_database" {
  command = plan
  variables {
    apps = { demo = { reader = { database = "demo", env = "READER_DATABASE_URL" } } }
  }
  expect_failures = [var.apps]
}
