# What the providers bill, and how much of their free plans is used: a small job
# asks them every 6 hours, and sends the numbers to Grafana.

locals {
  usage_account = "usage-reader@${var.project_id}.iam.gserviceaccount.com" # infra/bootstrap

  # The projects that have a key. Which ones isn't a secret, unlike the keys.
  neon_usage = { for app, key in var.neon_usage_keys : app => {
    project_id = var.neon_projects[app]
    key        = key
  } if key != "" }

  # The job's variable => its value. It leaves out a provider without keys.
  usage_secrets = merge(
    { GRAFANA_TOKEN = grafana_cloud_access_policy_token.usage.token },
    nonsensitive(length(local.neon_usage) > 0) ? { NEON_KEYS = jsonencode(local.neon_usage) } : {},
    nonsensitive(var.modal_token_id != "") ? { MODAL_TOKEN_ID = var.modal_token_id, MODAL_TOKEN_SECRET = var.modal_token_secret } : {},
  )
  usage_secret_names = nonsensitive(toset(keys(local.usage_secrets)))
}

# Can only write metrics.
resource "grafana_cloud_access_policy" "usage" {
  provider = grafana.cloud
  region   = data.grafana_cloud_stack.main.region_slug
  name     = "usage"
  scopes   = ["metrics:write"]

  realm {
    type       = "stack"
    identifier = data.grafana_cloud_stack.main.id
  }
}

resource "grafana_cloud_access_policy_token" "usage" {
  provider         = grafana.cloud
  region           = data.grafana_cloud_stack.main.region_slug
  access_policy_id = grafana_cloud_access_policy.usage.policy_id
  name             = "usage"
}

resource "google_secret_manager_secret" "usage" {
  for_each  = local.usage_secret_names
  secret_id = "usage-${each.key}"

  replication {
    user_managed {
      replicas { location = var.region }
    }
  }
}

resource "google_secret_manager_secret_version" "usage" {
  for_each    = local.usage_secret_names
  secret      = google_secret_manager_secret.usage[each.key].id
  secret_data = local.usage_secrets[each.key]
}

resource "google_secret_manager_secret_iam_member" "usage" {
  for_each  = local.usage_secret_names
  secret_id = google_secret_manager_secret.usage[each.key].id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${local.usage_account}"
}

resource "google_cloud_run_v2_job" "usage" {
  name                = "usage"
  location            = var.region
  deletion_protection = false

  template {
    template {
      service_account = local.usage_account
      max_retries     = 1
      timeout         = "300s"

      containers {
        image = "${var.region}-docker.pkg.dev/${var.project_id}/apps/usage:${var.image_tag}"

        dynamic "env" {
          for_each = {
            BUDGET_SUBSCRIPTION = "projects/${var.project_id}/subscriptions/budget-usage" # infra/bootstrap
            GRAFANA_OTLP_URL    = "${data.grafana_cloud_stack.main.otlp_url}/otlp"
            GRAFANA_USER        = data.grafana_cloud_stack.main.id
          }
          content {
            name  = env.key
            value = env.value
          }
        }

        dynamic "env" {
          for_each = local.usage_secret_names
          content {
            name = env.key
            value_source {
              secret_key_ref {
                secret  = "usage-${env.key}"
                version = "latest"
              }
            }
          }
        }
      }
    }
  }

  depends_on = [google_secret_manager_secret_version.usage, google_secret_manager_secret_iam_member.usage]
}

resource "google_cloud_run_v2_job_iam_member" "usage" {
  name     = google_cloud_run_v2_job.usage.name
  location = var.region
  role     = "roles/run.invoker"
  member   = "serviceAccount:${local.usage_account}"
}

resource "google_cloud_scheduler_job" "usage" {
  name      = "usage"
  region    = var.region
  schedule  = "30 */6 * * *"
  time_zone = "Etc/UTC"

  http_target {
    http_method = "POST"
    uri         = "https://run.googleapis.com/v2/${google_cloud_run_v2_job.usage.id}:run"
    oauth_token { service_account_email = local.usage_account }
  }

  depends_on = [google_cloud_run_v2_job_iam_member.usage]
}
