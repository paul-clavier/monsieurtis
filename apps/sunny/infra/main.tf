module "edge" {
  source = "../../../infra/modules/edge"

  name                  = "sunny"
  hostnames             = ["monsieurtis.com"]
  site_directory        = "${path.module}/../dist"
  cloudflare_account_id = var.cloudflare_account_id
  cloudflare_zone_id    = var.cloudflare_zone_id
}
