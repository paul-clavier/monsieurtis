module "server" {
  source = "../../../infra/modules/service"

  app           = "linlin"
  name          = "linlin-server"
  image         = "linlin-server:${var.image_tag}"
  migrate_image = "linlin-migrate:${var.image_tag}"
  health_path   = "/api"
  secrets       = ["DATABASE_URL", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"]
  env = {
    ENV                 = "production"
    CLIENT_HOST         = "linlin.monsieurtis.com"
    OIDC_ISSUER_URL     = "https://oauth.monsieurtis.com"
    S3_ENDPOINT         = "https://${var.cloudflare_account_id}.r2.cloudflarestorage.com"
    S3_REGION           = "auto"
    S3_BUCKET           = "linlin"
    S3_PHOTOS_PREFIX    = "photos/"
    S3_FORCE_PATH_STYLE = "true"
  }
  project_id = var.project_id
  region     = var.region
}

module "edge" {
  source = "../../../infra/modules/edge"

  name            = "linlin"
  hostnames       = ["linlin.monsieurtis.com", "api-linlin.monsieurtis.com"]
  site_directory  = "${path.module}/../linlin-client/dist"
  single_page_app = true
  routes = [{
    origin = module.server.url
    paths  = ["/api", "/api/*"]
  }]
  cloudflare_account_id = var.cloudflare_account_id
  cloudflare_zone_id    = var.cloudflare_zone_id
}

# The Swagger playground. The API answers on its address too, so that its calls
# stay on one origin.
module "playground" {
  source = "../../../infra/modules/edge"

  name            = "linlin-playground"
  hostnames       = ["openapi-linlin.monsieurtis.com"]
  site_directory  = "${path.module}/../linlin-playground/dist"
  single_page_app = true
  routes = [{
    origin = module.server.url
    paths  = ["/api", "/api/*"]
  }]
  cloudflare_account_id = var.cloudflare_account_id
  cloudflare_zone_id    = var.cloudflare_zone_id
}
