# An HTTP app in a container, on Cloud Run: it starts when it is called, and
# stops when nobody calls it any more. It has no CPU between two calls, so it
# must not work in the background: see `@monsieurtis/task-queue` for that.

locals {
  registry = "${var.region}-docker.pkg.dev/${var.project_id}/apps"
  account  = "${var.app}-app@${var.project_id}.iam.gserviceaccount.com"
  # Fixed by the platform, so that it is known before the service is there.
  url = "https://${var.name}-${data.google_project.this.number}.${var.region}.run.app"
}

data "google_project" "this" {
  project_id = var.project_id
}

# Before the new version gets a call, and only then: at every start of a
# container, it would add seconds to the first call.
resource "google_cloud_run_v2_job" "migrate" {
  count = var.migrate_image == null ? 0 : 1

  name                = "${var.name}-migrate"
  location            = var.region
  deletion_protection = false
  # A new image runs the job, and the deploy waits until it succeeded.
  run_execution_token = substr(sha256(var.migrate_image), 0, 8)

  template {
    template {
      service_account = local.account
      max_retries     = 1
      timeout         = "600s"

      containers {
        image = "${local.registry}/${var.migrate_image}"

        dynamic "env" {
          for_each = toset(var.migrate_secrets)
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

resource "google_cloud_run_v2_service" "this" {
  name     = var.name
  location = var.region
  # Open to the internet: the app checks who is calling.
  ingress              = "INGRESS_TRAFFIC_ALL"
  invoker_iam_disabled = true
  deletion_protection  = false

  template {
    service_account                  = local.account
    timeout                          = "${var.timeout_seconds}s"
    max_instance_request_concurrency = 80

    scaling {
      min_instance_count = 0
      # The ceiling of the bill, under an attack too.
      max_instance_count = var.max_instances
    }

    containers {
      image = "${local.registry}/${var.image}"

      ports { container_port = var.port }

      resources {
        limits            = { cpu = "1", memory = var.memory }
        cpu_idle          = true
        startup_cpu_boost = true
      }

      startup_probe {
        http_get { path = var.health_path }
        period_seconds    = 1
        timeout_seconds   = 1
        failure_threshold = 60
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

  depends_on = [google_cloud_run_v2_job.migrate]
}
