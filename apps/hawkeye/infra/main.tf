# The data pipeline. The pages come later: for now nothing here answers a call.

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

module "migrate" {
  source = "../../../infra/modules/job"

  app        = "hawkeye"
  name       = "hawkeye-migrate"
  image      = "hawkeye-migrate:${var.image_tag}"
  on_deploy  = "wait"
  secrets    = ["DATABASE_URL"]
  project_id = var.project_id
  region     = var.region
}

# What was played since the last time.
module "refresh" {
  source = "../../../infra/modules/job"

  app  = "hawkeye"
  name = "hawkeye-refresh"
  args = ["--recent", "--steps", "fetch,rankings,matches"]
  # Each run wakes the database for 5 minutes, and Neon gives 100 hours a month.
  schedule        = "0 */6 * * *"
  timeout_seconds = 900
  image           = local.pipeline.image
  secrets         = local.pipeline.secrets
  memory          = local.pipeline.memory
  env             = local.pipeline.env
  project_id      = var.project_id
  region          = var.region

  depends_on = [module.migrate]
}

# Everything since 2000. It only writes what changed, so it is long the first
# time only. A deploy starts it: a corrected name or rule then gets to the data.
module "import" {
  source = "../../../infra/modules/job"

  app  = "hawkeye"
  name = "hawkeye-import"
  # On Mondays, after the backup (03:00) and before a refresh.
  schedule        = "0 4 * * 1"
  on_deploy       = "start"
  timeout_seconds = 3600
  image           = local.pipeline.image
  secrets         = local.pipeline.secrets
  memory          = local.pipeline.memory
  env             = local.pipeline.env
  project_id      = var.project_id
  region          = var.region

  depends_on = [module.migrate]
}
