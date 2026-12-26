# The MCP gateway: one address for every app.

module "gateway" {
  source = "../../../infra/modules/service"

  app         = "tis"
  name        = "tis-gateway"
  image       = "tis-gateway:${var.image_tag}"
  health_path = "/healthz"
  env = {
    PUBLIC_URL      = "https://${local.hostname}"
    OIDC_ISSUER_URL = "https://oauth.monsieurtis.com"
    OIDC_CLIENT_ID  = "tis-mcp"
    APPS            = jsonencode(var.apps)
  }
  project_id = var.project_id
  region     = var.region
}

locals {
  hostname = "mcp.monsieurtis.com"
}

module "edge" {
  source = "../../../infra/modules/edge"

  name      = "tis-gateway"
  hostnames = [local.hostname]
  routes = [{
    origin = module.gateway.url
    paths = [
      "/mcp",
      # Where an MCP client finds how to sign in (RFC 9728).
      "/.well-known/oauth-protected-resource",
      "/.well-known/oauth-protected-resource/*",
    ]
  }]
  cloudflare_account_id = var.cloudflare_account_id
  cloudflare_zone_id    = var.cloudflare_zone_id
}
