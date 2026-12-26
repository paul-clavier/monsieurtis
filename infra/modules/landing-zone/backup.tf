# A dump of every database, each night by default, in the app's bucket. Neon's free plan
# can only go back 6 hours, and only while the account exists.

locals {
  backed_up = var.bucket ? var.databases : {}
}

resource "google_cloud_run_v2_job" "backup" {
  count = length(local.backed_up) > 0 ? 1 : 0

  name                = "${var.app}-backup"
  location            = var.region
  deletion_protection = false

  template {
    template {
      service_account = google_service_account.app.email
      max_retries     = 2
      timeout         = "900s"

      containers {
        image = var.backup_image

        dynamic "env" {
          for_each = {
            S3_ENDPOINT = "https://${var.cloudflare_account_id}.r2.cloudflarestorage.com"
            S3_BUCKET   = cloudflare_r2_bucket.app[0].name
            # The names of the variables that hold a database's address.
            DATABASES = join(" ", [for name, env in local.backed_up : "${name}=${env}"])
          }
          content {
            name  = env.key
            value = env.value
          }
        }

        dynamic "env" {
          for_each = local.secrets
          content {
            name = env.key
            value_source {
              secret_key_ref {
                secret  = google_secret_manager_secret.app[env.key].secret_id
                version = "latest"
              }
            }
          }
        }
      }
    }
  }

  depends_on = [
    google_secret_manager_secret_iam_member.app,
    google_secret_manager_secret_version.database,
    google_secret_manager_secret_version.bucket_id,
    google_secret_manager_secret_version.bucket_key,
  ]
}

resource "google_cloud_run_v2_job_iam_member" "backup" {
  count = length(local.backed_up) > 0 ? 1 : 0

  name     = google_cloud_run_v2_job.backup[0].name
  location = var.region
  role     = "roles/run.invoker"
  member   = google_service_account.app.member
}

resource "google_cloud_scheduler_job" "backup" {
  count = length(local.backed_up) > 0 ? 1 : 0

  name      = "${var.app}-backup"
  region    = var.region
  schedule  = var.backup_schedule
  time_zone = "Etc/UTC"

  http_target {
    http_method = "POST"
    uri         = "https://run.googleapis.com/v2/${google_cloud_run_v2_job.backup[0].id}:run"
    oauth_token { service_account_email = google_service_account.app.email }
  }

  depends_on = [google_cloud_run_v2_job_iam_member.backup]
}

resource "cloudflare_r2_bucket_lifecycle" "backup" {
  count = length(local.backed_up) > 0 ? 1 : 0

  account_id  = var.cloudflare_account_id
  bucket_name = cloudflare_r2_bucket.app[0].name
  rules = [{
    id         = "forget-old-backups"
    enabled    = true
    conditions = { prefix = "dbBackup/" }
    delete_objects_transition = {
      condition = { type = "Age", max_age = var.backup_days * 24 * 3600 }
    }
  }]
}
