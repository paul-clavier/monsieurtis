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
    condition     = module.gateway.url == local.url
    error_message = "The tasks go to another address than the gateway's."
  }
}
