###############################################################################
# App landing zones.
#
# Each entry in `var.apps` gets the platform-side resources it cannot create
# itself from its Helm chart (see infra/APPS.md):
#   - its namespace, owned here so platform Secrets can be written into it
#     before the app's first `helm upgrade --install`;
#   - optionally, one Civo Object Store bucket named `<app>`, with its own
#     credential handed over as the `platform-object-store` Secret. Civo binds
#     each bucket to a single credential and counts at least 500 GB of quota
#     per bucket, so an app keeps everything (uploads, database backups, …)
#     under top-level prefixes of that one bucket, e.g. `photos/`, `dbBackup/`.
#
# Everything this file writes into an app namespace is prefixed `platform-`,
# so it never collides with what the app's chart renders.
###############################################################################

locals {
  apps_with_buckets = { for app, cfg in var.apps : app => cfg if cfg.bucket }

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
  for_each = local.apps_with_buckets

  name          = each.key
  max_size_gb   = 500 # Civo minimum.
  region        = var.civo_region
  access_key_id = civo_object_store_credential.app[each.key].access_key_id
}

# Keys match the env vars the apps read, so a chart mounts it with `envFrom`.
# The bucket name is the app id; the chart sets it (and its prefixes).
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
