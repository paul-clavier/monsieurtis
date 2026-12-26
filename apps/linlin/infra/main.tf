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
    OIDC_CLIENT_ID      = "linlin"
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
    paths = [
      "/api",
      "/api/*",
      # Where an MCP client finds how to sign in (RFC 9728).
      "/.well-known/oauth-protected-resource",
      "/.well-known/oauth-protected-resource/*",
    ]
  }]
  cloudflare_account_id = var.cloudflare_account_id
  cloudflare_zone_id    = var.cloudflare_zone_id
}
