# The part of Kuma that runs here: its gateway (webhooks, the clock of the
# routines, the downloads of the app, and the encrypted sessions of its users)
# and its site. The app itself is on its users' computers.

locals {
  account  = "kuma-app@${var.project_id}.iam.gserviceaccount.com"
  requests = ["/webhooks/*", "/routines/*", "/releases/*", "/download/*", "/sessions", "/sessions/*"]
}

module "gateway" {
  source = "../../../infra/modules/service"

  app           = "kuma"
  name          = "kuma-gateway"
  image         = "kuma-gateway:${var.image_tag}"
  migrate_image = "kuma-migrate:${var.image_tag}"
  health_path   = "/healthz"
  secrets       = ["DATABASE_URL", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"]
  env = {
    PUBLIC_URL          = "https://kuma.monsieurtis.com"
    OIDC_ISSUER_URL     = "https://oauth.monsieurtis.com"
    OIDC_CLIENT_ID      = "kuma"
    S3_ENDPOINT         = "https://${var.cloudflare_account_id}.r2.cloudflarestorage.com"
    S3_REGION           = "auto"
    S3_BUCKET           = "kuma"
    S3_FORCE_PATH_STYLE = "true"
    # See `@monsieurtis/task-queue`.
    TASK_QUEUE_URL = "cloudtasks://${var.project_id}/${var.region}/${google_cloud_tasks_queue.gateway.name}?${join("&", [
      "target=${urlencode(local.url)}",
      "account=${urlencode(local.account)}",
    ])}"
  }
  # A sleeping server can take minutes to answer.
  timeout_seconds = 900
  project_id      = var.project_id
  region          = var.region
}

data "google_project" "this" {}

locals {
  # Not `module.gateway.url`: the gateway needs it to start.
  url = "https://kuma-gateway-${data.google_project.this.number}.${var.region}.run.app"
}

# Calls the gateway back later: it sleeps in between.
resource "google_cloud_tasks_queue" "gateway" {
  name     = "kuma-gateway"
  location = var.region

  rate_limits {
    max_concurrent_dispatches = 20
  }

  retry_config {
    max_attempts  = 8
    min_backoff   = "2s"
    max_backoff   = "120s"
    max_doublings = 5
  }
}

resource "google_cloud_tasks_queue_iam_member" "gateway" {
  name     = google_cloud_tasks_queue.gateway.name
  location = var.region
  role     = "roles/cloudtasks.enqueuer"
  member   = "serviceAccount:${local.account}"
}

# To have its tasks signed in its own name.
resource "google_service_account_iam_member" "gateway" {
  service_account_id = "projects/${var.project_id}/serviceAccounts/${local.account}"
  role               = "roles/iam.serviceAccountUser"
  member             = "serviceAccount:${local.account}"
}

# The clock books its own next time. This one is for the day a task got lost.
resource "google_cloud_scheduler_job" "clock" {
  name             = "kuma-clock"
  region           = var.region
  schedule         = "7 */6 * * *"
  time_zone        = "Etc/UTC"
  attempt_deadline = "900s"

  http_target {
    http_method = "POST"
    uri         = "${local.url}/tasks/routines"
    headers     = { "Content-Type" = "application/json" }
    body        = base64encode("{}")

    oidc_token {
      service_account_email = local.account
      audience              = local.url
    }
  }

  depends_on = [module.gateway]
}

module "edge" {
  source = "../../../infra/modules/edge"

  name           = "kuma"
  hostnames      = ["kuma.monsieurtis.com"]
  site_directory = "${path.module}/../site/dist"
  site_headers   = <<-EOT
    /assets/*
      Cache-Control: public, max-age=31536000, immutable
    /*
      Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
  EOT
  # Not `/tasks`: only the queue calls it, directly.
  routes                = [{ origin = module.gateway.url, paths = local.requests }]
  cloudflare_account_id = var.cloudflare_account_id
  cloudflare_zone_id    = var.cloudflare_zone_id
}
