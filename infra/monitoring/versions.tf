terraform {
  required_version = ">= 1.11"

  required_providers {
    google  = { source = "hashicorp/google", version = "~> 8.12" }
    grafana = { source = "grafana/grafana", version = "~> 5.3" }
    time    = { source = "hashicorp/time", version = "~> 0.13" }
  }
}

provider "google" {
  project = var.project_id
}

# Grafana Cloud takes three provider configs, each fed by the one before:
#   cloud  the account: looks the stack up, makes the credentials below
#   stack  the Grafana instance: data sources, dashboard, alerts
#   sm     Synthetic Monitoring: the uptime checks
# Only the first needs a credential from outside (see BOOTSTRAP.md).
provider "grafana" {
  alias                     = "cloud"
  cloud_access_policy_token = var.grafana_cloud_access_policy_token
}

provider "grafana" {
  alias = "stack"
  url   = data.grafana_cloud_stack.main.url
  auth  = grafana_cloud_stack_service_account_token.tofu.key
}

provider "grafana" {
  alias           = "sm"
  sm_url          = grafana_synthetic_monitoring_installation.main.stack_sm_api_url
  sm_access_token = grafana_synthetic_monitoring_installation.main.sm_access_token
}
