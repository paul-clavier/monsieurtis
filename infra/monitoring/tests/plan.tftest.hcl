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

run "names_every_site" {
  command = plan
  assert {
    condition     = toset(keys(var.uptime_checks)) == toset(keys(local.site_names))
    error_message = "Each site of `uptime_checks` needs its name in `site_names`, and the other way round."
  }
}

run "neon_and_modal_are_optional" {
  command = plan
  variables {
    neon_usage_keys    = { kuma = "napi_1", linlin = "" }
    modal_token_id     = "ak-1"
    modal_token_secret = "as-1"
  }
  assert {
    condition     = length(google_secret_manager_secret.usage) == 4
    error_message = "The job gets the keys that exist."
  }
}

# Google counts them there, and not in the project of the apps.
run "reads_gemini_in_the_project_of_its_keys" {
  command = plan
  assert {
    condition     = google_project_iam_member.grafana_gemini.project == var.gemini_project_id && google_project_iam_member.grafana_gemini.role == "roles/monitoring.viewer"
    error_message = "Grafana only reads the metrics of the Gemini project."
  }
  assert {
    condition = alltrue([
      for target in flatten([for panel in local.billing_dashboard.panels : try(panel.targets, [])]) :
      target.promQLQuery.projectName == (strcontains(target.promQLQuery.expr, "generativelanguage") ? var.gemini_project_id : var.project_id)
      if can(target.promQLQuery.projectName)
    ])
    error_message = "Each query asks the project that has its metrics."
  }
  assert {
    condition     = local.alerts.google.rules["Free tier: Gemini"].project == var.gemini_project_id
    error_message = "The alert asks the project of the Gemini keys."
  }
}

# Else, a dashboard set to the last hour shows a whole day as one of its minutes.
run "a_chart_per_day_shows_days" {
  command = plan
  assert {
    condition     = alltrue([for panel in values(local.chart_panels) : panel.timeFrom == "30d" if panel.interval == "1d"])
    error_message = "A chart with a bar per day needs `days`."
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
