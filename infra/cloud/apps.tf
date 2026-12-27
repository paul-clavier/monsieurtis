# What each app finds ready before its first deploy. See infra/APPS.md.
module "landing_zone" {
  source   = "../modules/landing-zone"
  for_each = var.apps

  app                   = each.key
  databases             = each.value.databases
  reader                = each.value.reader
  bucket                = each.value.bucket
  credentials_version   = each.value.credentials_version
  backup_schedule       = each.value.backup.schedule
  backup_days           = each.value.backup.days
  backup_image          = "${var.region}-docker.pkg.dev/${var.project_id}/apps/backup:${var.image_tag}"
  region                = var.region
  neon_region           = var.neon_region
  neon_org_id           = var.neon_org_id
  cloudflare_account_id = var.cloudflare_account_id
}
