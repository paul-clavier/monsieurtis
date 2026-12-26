# Opens the sites from outside, every 5 minutes. The services behind them are
# watched by what they answer (alerts.tf): calling them would keep them awake.
resource "grafana_cloud_access_policy" "synthetics" {
  provider = grafana.cloud
  region   = data.grafana_cloud_stack.main.region_slug
  name     = "synthetics"
  scopes   = ["metrics:write", "logs:write", "traces:write", "stacks:read"]

  realm {
    type       = "stack"
    identifier = data.grafana_cloud_stack.main.id
  }
}

resource "grafana_cloud_access_policy_token" "synthetics" {
  provider         = grafana.cloud
  region           = data.grafana_cloud_stack.main.region_slug
  access_policy_id = grafana_cloud_access_policy.synthetics.policy_id
  name             = "synthetics"
}

resource "grafana_synthetic_monitoring_installation" "main" {
  provider              = grafana.cloud
  stack_id              = data.grafana_cloud_stack.main.id
  metrics_publisher_key = grafana_cloud_access_policy_token.synthetics.token
  stack_sm_api_url      = var.uptime_api_url
}

data "grafana_synthetic_monitoring_probes" "public" {
  provider   = grafana.sm
  depends_on = [grafana_synthetic_monitoring_installation.main]
}

resource "grafana_synthetic_monitoring_check" "uptime" {
  provider = grafana.sm
  for_each = var.uptime_checks

  job                = each.key
  target             = each.value
  frequency          = 5 * 60 * 1000
  timeout            = 10 * 1000
  probes             = [data.grafana_synthetic_monitoring_probes.public.probes[var.uptime_probe]]
  basic_metrics_only = true

  settings {
    http {
      fail_if_not_ssl = true
    }
  }
}
