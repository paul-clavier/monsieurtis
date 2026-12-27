# The site and its API, that only reads the database. The jobs fill it. The agent
# runs on Modal: the workflow deploys it, and gives its address.

locals {
  pipeline = {
    image   = "hawkeye-server:${var.image_tag}"
    secrets = ["DATABASE_URL", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"]
    # The first import held 1.4 GB.
    memory = "2Gi"
    env = {
      S3_ENDPOINT         = "https://${var.cloudflare_account_id}.r2.cloudflarestorage.com"
      S3_REGION           = "auto"
      S3_BUCKET           = "hawkeye"
      S3_RAW_PREFIX       = "raw/"
      S3_FORCE_PATH_STYLE = "true"
    }
  }
}

module "server" {
  source = "../../../infra/modules/service"

  app           = "hawkeye"
  name          = "hawkeye-server"
  image         = local.pipeline.image
  migrate_image = "hawkeye-migrate:${var.image_tag}"
  health_path   = "/api"
  secrets       = concat(["DATABASE_URL", "READER_DATABASE_URL"], local.agent_secrets)
  # It makes the agent's role, and says what it can read.
  migrate_secrets = ["DATABASE_URL", "READER_DATABASE_URL"]
  env = {
    OIDC_ISSUER_URL = "https://oauth.monsieurtis.com"
    AGENT_URL       = var.agent_url
    # Counts what people ask without keeping who they are.
    VISITOR_SECRET = random_password.visitor.result
  }
  project_id = var.project_id
  region     = var.region
}

module "edge" {
  source = "../../../infra/modules/edge"

  name            = "hawkeye"
  hostnames       = ["hawkeye.monsieurtis.com"]
  site_directory  = "${path.module}/../hawkeye-client/dist"
  single_page_app = true
  routes = [
    {
      origin = module.server.url
      paths  = ["/api", "/api/*", "/sitemap.xml"]
    },
    {
      origin = module.server.url
      pages  = "/api/pages"
      paths  = ["/", "/rankings", "/palmares", "/palmares/*", "/explore", "/records", "/agent"]
    },
  ]
  cloudflare_account_id = var.cloudflare_account_id
  cloudflare_zone_id    = var.cloudflare_zone_id
}

# What was played since the last time.
module "refresh" {
  source = "../../../infra/modules/job"

  app             = "hawkeye"
  name            = "hawkeye-refresh"
  args            = ["dist/pipeline.js", "--recent", "--steps", "fetch,rankings,matches,records"]
  schedule        = "0 5 * * *"
  timeout_seconds = 900
  image           = local.pipeline.image
  secrets         = local.pipeline.secrets
  memory          = local.pipeline.memory
  env             = local.pipeline.env
  project_id      = var.project_id
  region          = var.region

  # After its migration.
  depends_on = [module.server]
}

# Everything since 2000. It only writes what changed, so it is long the first
# time only. A deploy starts it: a corrected name or rule then gets to the data.
module "import" {
  source = "../../../infra/modules/job"

  app  = "hawkeye"
  name = "hawkeye-import"
  args = ["dist/pipeline.js"]
  # Each month, after the backup (Mondays, 03:00) and before the refresh.
  schedule        = "0 4 1 * *"
  on_deploy       = "start"
  timeout_seconds = 3600
  image           = local.pipeline.image
  secrets         = local.pipeline.secrets
  memory          = local.pipeline.memory
  env             = local.pipeline.env
  project_id      = var.project_id
  region          = var.region

  # After its migration.
  depends_on = [module.server]
}
