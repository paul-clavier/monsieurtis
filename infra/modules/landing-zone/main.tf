# What an app finds ready before its first deploy: an identity to run as, and,
# if it asks for them, databases and a bucket. The keys are written to Secret
# Manager as `<app>-<ENV_NAME>`, where the app's own root reads them by name.

locals {
  secrets = toset(concat(
    values(var.databases),
    var.reader == null ? [] : [var.reader.env],
    var.bucket ? ["S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"] : [],
  ))
}

# What the app runs as. It can read its own secrets, and nothing else.
resource "google_service_account" "app" {
  account_id   = "${var.app}-app"
  display_name = "${var.app} (runs the app)"
}

resource "google_secret_manager_secret" "app" {
  for_each  = local.secrets
  secret_id = "${var.app}-${each.key}"

  replication {
    user_managed {
      replicas { location = var.region }
    }
  }
}

resource "google_secret_manager_secret_iam_member" "app" {
  for_each  = local.secrets
  secret_id = google_secret_manager_secret.app[each.key].id
  role      = "roles/secretmanager.secretAccessor"
  member    = google_service_account.app.member
}

################################
#          DATABASES           #
################################
# One Neon project per app: the free compute hours are counted per project, and
# an app can't reach the databases of another.

resource "neon_project" "app" {
  count = length(var.databases) > 0 ? 1 : 0

  name       = var.app
  org_id     = var.neon_org_id
  region_id  = var.neon_region
  pg_version = 18
  # What the free plan keeps. The real backups are in backup.tf.
  history_retention_seconds = 21600
  autoscaling_limit_min_cu  = 0.25
  autoscaling_limit_max_cu  = 1

  lifecycle { prevent_destroy = true }
}

resource "neon_role" "app" {
  count = length(var.databases) > 0 ? 1 : 0

  project_id = neon_project.app[0].id
  branch_id  = neon_project.app[0].branch.id
  name       = var.app
}

resource "neon_database" "app" {
  for_each = var.databases

  project_id = neon_project.app[0].id
  branch_id  = neon_project.app[0].branch.id
  name       = each.key
  owner_name = neon_role.app[0].name

  lifecycle { prevent_destroy = true }
}

# Read when it is needed, and never stored in the state.
ephemeral "neon_connection_uri" "app" {
  for_each = var.databases

  project_id = neon_project.app[0].id
  branch_id  = neon_project.app[0].branch.id
  role       = neon_role.app[0].name
  database   = neon_database.app[each.key].name
}

resource "google_secret_manager_secret_version" "database" {
  for_each = var.databases

  secret = google_secret_manager_secret.app[each.value].id
  # The drivers of Kratos, Hydra and Keto refuse this option. The connection is
  # encrypted without it (`sslmode=require`).
  secret_data_wo         = replace(ephemeral.neon_connection_uri.app[each.key].uri, "/[?&]channel_binding=[a-z]+$/", "")
  secret_data_wo_version = var.credentials_version
}

# A second way in, for SQL that we didn't write. The password is only made here:
# the app's migration job gives it to the role, with its rights. Neon's own
# `neon_role` would come with the rights of an owner.
ephemeral "random_password" "reader" {
  count = var.reader == null ? 0 : 1

  length  = 48
  special = false
}

resource "google_secret_manager_secret_version" "reader" {
  count = var.reader == null ? 0 : 1

  secret = google_secret_manager_secret.app[var.reader.env].id
  secret_data_wo = replace(
    replace(ephemeral.neon_connection_uri.app[var.reader.database].uri, "/[?&]channel_binding=[a-z]+$/", ""),
    "/:\\/\\/[^@]+@/",
    "://${replace(var.app, "-", "_")}_reader:${ephemeral.random_password.reader[0].result}@",
  )
  secret_data_wo_version = var.credentials_version
}

################################
#            BUCKET            #
################################

resource "cloudflare_r2_bucket" "app" {
  count = var.bucket ? 1 : 0

  account_id = var.cloudflare_account_id
  name       = var.app
  location   = "weur"

  lifecycle { prevent_destroy = true }
}

data "cloudflare_account_api_token_permission_groups_list" "r2" {
  count      = var.bucket ? 1 : 0
  account_id = var.cloudflare_account_id
}

resource "cloudflare_account_token" "bucket" {
  count = var.bucket ? 1 : 0

  account_id = var.cloudflare_account_id
  name       = "${var.app}-bucket"
  policies = [{
    effect = "allow"
    permission_groups = [
      for group in data.cloudflare_account_api_token_permission_groups_list.r2[0].result :
      { id = group.id } if group.name == "Workers R2 Storage Bucket Item Write"
    ]
    resources = jsonencode({
      "com.cloudflare.edge.r2.bucket.${var.cloudflare_account_id}_default_${cloudflare_r2_bucket.app[0].name}" = "*"
    })
  }]
}

# R2 takes a Cloudflare token as an S3 key: its id, and the hash of its value.
resource "google_secret_manager_secret_version" "bucket_id" {
  count                  = var.bucket ? 1 : 0
  secret                 = google_secret_manager_secret.app["S3_ACCESS_KEY_ID"].id
  secret_data_wo         = cloudflare_account_token.bucket[0].id
  secret_data_wo_version = var.credentials_version
}

resource "google_secret_manager_secret_version" "bucket_key" {
  count                  = var.bucket ? 1 : 0
  secret                 = google_secret_manager_secret.app["S3_SECRET_ACCESS_KEY"].id
  secret_data_wo         = sha256(cloudflare_account_token.bucket[0].value)
  secret_data_wo_version = var.credentials_version
}
