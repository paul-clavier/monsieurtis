# Grafana reads Google's metrics and logs where they are: Cloud Run writes them
# there anyway, for free, and nothing has to run to copy them.

# A key, and not the keyless access that GitHub has: Grafana Cloud can't use
# that for alerts. The account is read only (infra/bootstrap/monitoring.tf).
resource "google_service_account_key" "grafana" {
  service_account_id = "projects/${var.project_id}/serviceAccounts/grafana-reader@${var.project_id}.iam.gserviceaccount.com"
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
