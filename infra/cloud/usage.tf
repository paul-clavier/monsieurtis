# How much of Neon's free plan each app uses, for Grafana (infra/monitoring). One
# key per project: the organization's own could delete every database.

locals {
  # Known before the apply, unlike the ids of the projects.
  neon_apps = toset([for app, needs in var.apps : app if length(needs.databases) > 0])
}

resource "neon_org_api_key" "usage" {
  for_each = local.neon_apps

  name       = "usage-${each.key}"
  org_id     = var.neon_org_id
  project_id = module.landing_zone[each.key].neon_project_id
}

resource "google_secret_manager_secret" "usage" {
  secret_id = "usage-NEON_KEYS"

  replication {
    user_managed {
      replicas { location = var.region }
    }
  }
}

resource "google_secret_manager_secret_version" "usage" {
  secret = google_secret_manager_secret.usage.id
  secret_data = jsonencode({ for app in local.neon_apps : app => {
    project_id = module.landing_zone[app].neon_project_id
    key        = neon_org_api_key.usage[app].key
  } })
}

resource "google_secret_manager_secret_iam_member" "usage" {
  secret_id = google_secret_manager_secret.usage.id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:usage-reader@${var.project_id}.iam.gserviceaccount.com" # infra/bootstrap
}
