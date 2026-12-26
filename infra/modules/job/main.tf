# A container that does its work, then exits, on Cloud Run: at a schedule, at
# each deploy, or both. A server that must answer calls is a `service`.

locals {
  account = "${var.app}-app@${var.project_id}.iam.gserviceaccount.com"
  # Another one for each image: the job then runs once.
  token = substr(sha256(var.image), 0, 8)
}

resource "google_cloud_run_v2_job" "this" {
  name                = var.name
  location            = var.region
  deletion_protection = false
  # The deploy waits for the first, and fails with it. It only starts the second.
  run_execution_token   = var.on_deploy == "wait" ? local.token : null
  start_execution_token = var.on_deploy == "start" ? local.token : null

  template {
    template {
      service_account = local.account
      max_retries     = var.max_retries
      timeout         = "${var.timeout_seconds}s"

      containers {
        image = "${var.region}-docker.pkg.dev/${var.project_id}/apps/${var.image}"
        args  = var.args

        resources {
          limits = { cpu = "1", memory = var.memory }
        }

        dynamic "env" {
          for_each = var.env
          content {
            name  = env.key
            value = env.value
          }
        }

        dynamic "env" {
          for_each = toset(var.secrets)
          content {
            name = env.key
            value_source {
              secret_key_ref {
                secret  = "${var.app}-${env.key}"
                version = "latest"
              }
            }
          }
        }
      }
    }
  }
}

resource "google_cloud_run_v2_job_iam_member" "schedule" {
  count = var.schedule == null ? 0 : 1

  name     = google_cloud_run_v2_job.this.name
  location = var.region
  role     = "roles/run.invoker"
  member   = "serviceAccount:${local.account}"
}

resource "google_cloud_scheduler_job" "this" {
  count = var.schedule == null ? 0 : 1

  name      = var.name
  region    = var.region
  schedule  = var.schedule
  time_zone = "Etc/UTC"

  http_target {
    http_method = "POST"
    uri         = "https://run.googleapis.com/v2/projects/${var.project_id}/locations/${var.region}/jobs/${google_cloud_run_v2_job.this.name}:run"
    oauth_token { service_account_email = local.account }
  }

  depends_on = [google_cloud_run_v2_job_iam_member.schedule]
}
