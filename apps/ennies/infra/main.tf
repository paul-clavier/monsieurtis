module "edge" {
  source = "../../../infra/modules/edge"

  name                  = "ennies"
  hostnames             = ["ennies.monsieurtis.com"]
  site_directory        = "${path.module}/../dist"
  single_page_app       = true
  cloudflare_account_id = var.cloudflare_account_id
  cloudflare_zone_id    = var.cloudflare_zone_id
}
