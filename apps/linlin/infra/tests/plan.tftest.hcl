# Plans with made up providers: no account, no secret.
mock_provider "google" {
  mock_data "google_project" {
    defaults = { number = "123456789" }
  }
}
mock_provider "cloudflare" {}

variables {
  image_tag             = "abc"
  cloudflare_account_id = "account"
  cloudflare_zone_id    = "zone"
}

run "plan" {
  command = plan

  assert {
    condition     = module.server.url == "https://linlin-server-123456789.europe-west1.run.app"
    error_message = "Not the address that Cloud Run gives."
  }
}
