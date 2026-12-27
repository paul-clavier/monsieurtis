# Grafana reads Google's metrics and logs where they are: Cloud Run writes them
# there anyway, for free, and nothing has to run to copy them.

# Read only, and no access to secrets, databases or images.
resource "google_service_account" "grafana" {
  account_id   = "grafana-reader"
  display_name = "Grafana Cloud (reads metrics and logs)"
}

# The only two roles that infra/bootstrap lets this root give, and the only one
# in the project of the Gemini keys, below.
resource "google_project_iam_member" "grafana" {
  for_each = toset(["roles/logging.viewer", "roles/monitoring.viewer"])

  project = var.project_id
  role    = each.key
  member  = google_service_account.grafana.member
}

# How much of Gemini's free tier is used. Google counts it in the keys' project.
resource "google_project_iam_member" "grafana_gemini" {
  project = var.gemini_project_id
  role    = "roles/monitoring.viewer"
  member  = google_service_account.grafana.member
}

# Whoever applies this root makes the key below: keys of this account only.
resource "google_service_account_iam_member" "deployer_makes_keys" {
  service_account_id = google_service_account.grafana.name
  role               = "roles/iam.serviceAccountKeyAdmin"
  member             = "serviceAccount:github-deployer@${var.project_id}.iam.gserviceaccount.com"
}

# Google takes a minute or two to apply a new right.
resource "time_sleep" "rights" {
  create_duration = "120s"
  triggers        = { right = google_service_account_iam_member.deployer_makes_keys.id }
}

# A key, and not the keyless access that GitHub has: Grafana Cloud can't use
# that for alerts.
resource "google_service_account_key" "grafana" {
  service_account_id = google_service_account.grafana.name

  depends_on = [time_sleep.rights]
}

locals {
  google_key = jsondecode(base64decode(google_service_account_key.grafana.private_key))
  google_auth = {
    authenticationType = "jwt"
    clientEmail        = local.google_key.client_email
    defaultProject     = var.project_id
    tokenUri           = "https://oauth2.googleapis.com/token"
  }
}

resource "grafana_data_source" "metrics" {
  provider = grafana.stack
  type     = "stackdriver"
  name     = "Google metrics"
  uid      = "google-metrics"

  json_data_encoded        = jsonencode(local.google_auth)
  secure_json_data_encoded = jsonencode({ privateKey = local.google_key.private_key })
}

resource "grafana_cloud_plugin_installation" "logs" {
  provider   = grafana.cloud
  stack_slug = data.grafana_cloud_stack.main.slug
  slug       = "googlecloud-logging-datasource"
  version    = "1.9.0"
}

# To search in Explore. It can't feed an alert.
resource "grafana_data_source" "logs" {
  provider = grafana.stack
  type     = grafana_cloud_plugin_installation.logs.slug
  name     = "Google logs"
  uid      = "google-logs"

  json_data_encoded        = jsonencode(local.google_auth)
  secure_json_data_encoded = jsonencode({ privateKey = local.google_key.private_key })
}
