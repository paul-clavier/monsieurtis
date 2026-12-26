# Plans with made up providers: no account, no secret.
mock_provider "time" {}
mock_provider "google" {
  mock_resource "google_service_account" {
    defaults = {
      name   = "projects/demo/serviceAccounts/grafana-reader@demo.iam.gserviceaccount.com"
      member = "serviceAccount:grafana-reader@demo.iam.gserviceaccount.com"
    }
  }
  mock_resource "google_service_account_key" {
    # {"client_email":"grafana-reader@demo.iam.gserviceaccount.com","private_key":"demo"}
    defaults = { private_key = "eyJjbGllbnRfZW1haWwiOiJncmFmYW5hLXJlYWRlckBkZW1vLmlhbS5nc2VydmljZWFjY291bnQuY29tIiwicHJpdmF0ZV9rZXkiOiJkZW1vIn0=" }
  }
}
mock_provider "grafana" {
  alias = "cloud"
}
mock_provider "grafana" {
  alias = "stack"
}
mock_provider "grafana" {
  alias = "sm"
  mock_data "grafana_synthetic_monitoring_probes" {
    defaults = { probes = { Frankfurt = 1 } }
  }
}

variables {
  grafana_cloud_access_policy_token = "token"
  image_tag                         = "abc"
}

run "plan" {
  command = plan
}

run "modal_is_optional" {
  command = plan
  variables {
    modal_token_id     = "ak-1"
    modal_token_secret = "as-1"
  }
  assert {
    condition     = length(google_secret_manager_secret.usage) == 3
    error_message = "Modal's token is given to the job when there is one."
  }
}

run "refuses_a_check_that_wakes_the_sign_in" {
  command = plan
  variables {
    uptime_checks = { login = "https://login.monsieurtis.com/health/ready" }
  }
  expect_failures = [var.uptime_checks]
}

run "refuses_a_check_that_wakes_an_api" {
  command = plan
  variables {
    uptime_checks = { linlin = "https://linlin.monsieurtis.com/api" }
  }
  expect_failures = [var.uptime_checks]
}
