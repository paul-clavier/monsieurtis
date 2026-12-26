# The Grafana Cloud stack is created by hand at sign-up (the free tier has one)
# and only read here.
data "grafana_cloud_stack" "main" {
  provider = grafana.cloud
  slug     = var.grafana_cloud_stack_slug
}

# What this root manages the data sources, dashboard and alerts with.
resource "grafana_cloud_stack_service_account" "tofu" {
  provider   = grafana.cloud
  stack_slug = data.grafana_cloud_stack.main.slug
  name       = "opentofu"
  role       = "Admin"
}

resource "grafana_cloud_stack_service_account_token" "tofu" {
  provider           = grafana.cloud
  stack_slug         = data.grafana_cloud_stack.main.slug
  service_account_id = grafana_cloud_stack_service_account.tofu.id
  name               = "opentofu"
}
