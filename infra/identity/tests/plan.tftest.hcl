# Plans with made up providers: no account, no secret.
mock_provider "google" {
  mock_data "google_project" {
    defaults = { number = "123456789" }
  }
}
mock_provider "cloudflare" {}

variables {
  image_tag                  = "abc"
  cloudflare_account_id      = "account"
  cloudflare_zone_id         = "zone"
  kratos_cookie_secret       = "a"
  kratos_cipher_secret       = "b"
  hydra_system_secret        = "c"
  google_oauth_client_id     = "d"
  google_oauth_client_secret = "e"
  smtp_connection_uri        = "smtp://localhost"
}

run "plan" {
  command = plan

  assert {
    condition     = alltrue([for c in google_cloud_run_v2_service.identity.template[0].containers : length(c.ports) == 0 if c.name != "proxy"])
    error_message = "Only the proxy can be reached."
  }

  assert {
    condition     = alltrue([for c in google_cloud_run_v2_service.identity.template[0].containers : c.resources[0].cpu_idle])
    error_message = "The sign-in would be paid for 15 minutes after each call, and use up the free hours."
  }

  assert {
    condition     = length(setsubtract(["/login", "/registration", "/recovery", "/consent", "/denied", "/logout", "/favicon.svg"], local.crocus_paths)) == 0
    error_message = "A page of the sign-in can't be opened from outside."
  }

  assert {
    condition     = length(setintersection(["/healthz", "/token-hook", "/__root", "/index", "/*"], local.crocus_paths)) == 0
    error_message = "Something private, or everything, can be opened from outside."
  }
}

run "keeps_an_app_for_its_owner" {
  command = plan
  variables {
    registered_apps = {
      linlin  = { redirect_uris = ["https://linlin.monsieurtis.com/auth/callback"] }
      private = { redirect_uris = ["https://private.monsieurtis.com/auth/callback"], owner_only = true }
    }
    user_groups = { monsieurtis_friends = { apps = ["*"] } }
  }

  assert {
    condition     = contains(local.desired.owner.apps, "private")
    error_message = "The owner can't open it."
  }
  assert {
    condition     = length([for t in local.desired.tuples : t if t.object == "private"]) == 0
    error_message = "A group can open an app that is for its owner only."
  }
  assert {
    condition     = length([for t in local.desired.tuples : t if t.object == "linlin" && try(t.subject_set.object, "") == "monsieurtis_friends"]) == 1
    error_message = "\"*\" must still open the other apps."
  }
}

run "refuses_an_admin_without_access" {
  command = plan
  variables {
    user_groups = { cooks = { apps = ["kuma"], admin_of = ["linlin"] } }
  }
  expect_failures = [google_cloud_run_v2_job.setup]
}

run "refuses_a_group_for_an_unknown_app" {
  command = plan
  variables {
    user_groups = { friends = { apps = ["nothing"] } }
  }
  expect_failures = [google_cloud_run_v2_job.setup]
}
