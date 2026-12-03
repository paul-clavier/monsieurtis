###############################################################################
# App landing zones.
#
# Each entry in `var.apps` gets the platform-side resources it cannot create
# itself from its Helm chart (see infra/APPS.md):
#   - its namespace, owned here so platform Secrets can be written into it
#     before the app's first `helm upgrade --install`;
#   - optionally, Civo Object Store buckets (`<app>-<name>`) sharing one
#     per-app credential, handed over as the `platform-object-store` Secret.
#
# Everything this file writes into an app namespace is prefixed `platform-`,
# so it never collides with what the app's chart renders.
###############################################################################

locals {
  # "<app>-<bucket>" => app
  app_buckets = merge([
    for app, cfg in var.apps : { for b in cfg.buckets : "${app}-${b}" => app }
  ]...)

  apps_with_buckets = { for app, cfg in var.apps : app => cfg if length(cfg.buckets) > 0 }

  object_store_endpoint = "https://objectstore.${lower(var.civo_region)}.civo.com"
}

resource "kubernetes_namespace" "app" {
  for_each = var.apps

  metadata {
    name = each.key
    labels = {
      "monsieurtis.com/app" = each.key
    }
  }
}

resource "civo_object_store_credential" "app" {
  for_each = local.apps_with_buckets

  name   = each.key
  region = var.civo_region
}

resource "civo_object_store" "app" {
  for_each = local.app_buckets

  name          = each.key
  max_size_gb   = 500 # Civo minimum.
  region        = var.civo_region
  access_key_id = civo_object_store_credential.app[each.value].access_key_id
}

# Keys match the env vars the apps read, so a chart mounts it with `envFrom`.
# Bucket names are deterministic (`<app>-<name>`) and set by the chart.
resource "kubernetes_secret" "object_store" {
  for_each = local.apps_with_buckets

  metadata {
    name      = "platform-object-store"
    namespace = kubernetes_namespace.app[each.key].metadata[0].name
  }

  data = {
    S3_ENDPOINT          = local.object_store_endpoint
    S3_REGION            = var.civo_region
    S3_ACCESS_KEY_ID     = civo_object_store_credential.app[each.key].access_key_id
    S3_SECRET_ACCESS_KEY = civo_object_store_credential.app[each.key].secret_access_key
  }

  depends_on = [civo_object_store.app]
}

###############################################################################
# Database backups.
#
# One platform-owned bucket holds every app's CNPG backups, each under its own
# `<app>/` prefix. Civo ties a bucket to a single credential, so apps with
# `db_backup = true` share that credential: it is delivered to each of them as
# the `platform-db-backup` Secret, with the keys CNPG's `s3Credentials` reads.
# The chart sets `destinationPath` to `s3://<bucket>/<app>` (CNPG cannot read it
# from a Secret), plus retention and schedule (`retentionPolicy`,
# `ScheduledBackup`).
###############################################################################

locals {
  apps_with_db_backup = { for app, cfg in var.apps : app => cfg if cfg.db_backup }
}

resource "civo_object_store_credential" "db_backups" {
  name   = "db-backups"
  region = var.civo_region
}

resource "civo_object_store" "db_backups" {
  name          = var.db_backup_bucket
  max_size_gb   = 500 # Civo minimum.
  region        = var.civo_region
  access_key_id = civo_object_store_credential.db_backups.access_key_id
}

resource "kubernetes_secret" "db_backup" {
  for_each = local.apps_with_db_backup

  metadata {
    name      = "platform-db-backup"
    namespace = kubernetes_namespace.app[each.key].metadata[0].name
  }

  data = {
    ACCESS_KEY_ID     = civo_object_store_credential.db_backups.access_key_id
    ACCESS_SECRET_KEY = civo_object_store_credential.db_backups.secret_access_key
  }

  depends_on = [civo_object_store.db_backups]
}
