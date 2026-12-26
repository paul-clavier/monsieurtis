# The whole sign-in, as one service: five containers that share a localhost,
# where only the proxy can be reached. See image/config/Caddyfile.

locals {
  registry       = "${var.region}-docker.pkg.dev/${var.project_id}/apps"
  identity_image = "${local.registry}/identity:${var.image_tag}"

  account    = "identity-app@${var.project_id}.iam.gserviceaccount.com"
  login_host = "login.${var.domain}"
  oauth_host = "oauth.${var.domain}"

  # Kratos's variable => the secret's name.
  kratos_secrets = {
    SECRETS_COOKIE                                            = "SECRETS_COOKIE"
    SECRETS_CIPHER                                            = "SECRETS_CIPHER"
    COURIER_SMTP_CONNECTION_URI                               = "SMTP_CONNECTION_URI"
    SELFSERVICE_METHODS_OIDC_CONFIG_PROVIDERS_0_CLIENT_ID     = "GOOGLE_CLIENT_ID"
    SELFSERVICE_METHODS_OIDC_CONFIG_PROVIDERS_0_CLIENT_SECRET = "GOOGLE_CLIENT_SECRET"
  }

  # The proxy is apart: it has the port. Together they use one CPU.
  servers = {
    kratos = {
      image   = local.identity_image
      command = ["/serve.sh", "kratos", "serve", "all", "--config", "/config/kratos.yaml", "--watch-courier"]
      cpu     = "0.25"
      env     = {}
      secrets = merge({ DSN = "KRATOS_DSN" }, local.kratos_secrets)
    }
    hydra = {
      image   = local.identity_image
      command = ["/serve.sh", "hydra", "serve", "all", "--config", "/config/hydra.yaml"]
      cpu     = "0.25"
      env     = { OAUTH2_TOKEN_HOOK_AUTH_CONFIG_VALUE = random_password.token_hook.result }
      secrets = { DSN = "HYDRA_DSN", SECRETS_SYSTEM = "SECRETS_SYSTEM" }
    }
    keto = {
      image   = local.identity_image
      command = ["/serve.sh", "keto", "serve", "all", "--config", "/config/keto.yaml"]
      cpu     = "0.1"
      env     = {}
      secrets = { DSN = "KETO_DSN" }
    }
    crocus = {
      image   = "${local.registry}/crocus:${var.image_tag}"
      command = null
      cpu     = "0.25"
      env = {
        HOST                = "0.0.0.0"
        KRATOS_PUBLIC_URL   = "https://${local.login_host}"
        KRATOS_INTERNAL_URL = "http://127.0.0.1:4433"
        KRATOS_ADMIN_URL    = "http://127.0.0.1:4434"
        HYDRA_ADMIN_URL     = "http://127.0.0.1:4445"
        KETO_READ_URL       = "http://127.0.0.1:4466"
        PUBLIC_AUTH_ORIGIN  = "https://${local.login_host}"
        TOKEN_HOOK_SECRET   = random_password.token_hook.result
      }
      secrets = {}
    }
  }
}

data "google_project" "this" {}

resource "google_cloud_run_v2_service" "identity" {
  name                 = "identity"
  location             = var.region
  ingress              = "INGRESS_TRAFFIC_ALL"
  invoker_iam_disabled = true
  deletion_protection  = false

  template {
    service_account                  = local.account
    timeout                          = "60s"
    max_instance_request_concurrency = 80

    scaling {
      min_instance_count = 0
      max_instance_count = 1
    }

    containers {
      name    = "proxy"
      image   = local.identity_image
      command = ["caddy", "run", "--config", "/config/Caddyfile", "--adapter", "caddyfile"]

      ports { container_port = 8080 }

      env {
        name  = "EDGE_SECRET"
        value = random_password.edge.result
      }

      # Paid while it answers, and paused between two calls. Kratos sends its
      # emails after it answered: Crocus waits for them (see the Caddyfile).
      resources {
        limits            = { cpu = "0.15", memory = "128Mi" }
        cpu_idle          = true
        startup_cpu_boost = true
      }

      startup_probe {
        http_get { path = "/healthz" }
        period_seconds    = 1
        timeout_seconds   = 1
        failure_threshold = 60
      }
    }

    dynamic "containers" {
      for_each = local.servers
      content {
        name    = containers.key
        image   = containers.value.image
        command = containers.value.command

        resources {
          limits            = { cpu = containers.value.cpu, memory = "128Mi" }
          cpu_idle          = true
          startup_cpu_boost = true
        }

        dynamic "env" {
          for_each = merge(containers.value.env, containers.key == "crocus" ? { PORT = "3000" } : {})
          content {
            name  = env.key
            value = env.value
          }
        }

        dynamic "env" {
          for_each = containers.value.secrets
          content {
            name = env.key
            value_source {
              secret_key_ref {
                secret  = "identity-${env.value}"
                version = "latest"
              }
            }
          }
        }
      }
    }
  }

  depends_on = [google_cloud_run_v2_job.setup]
}

# Only these paths wake the service: each start takes seconds, and is paid.
# Crawlers try hundreds of others all day long.
locals {
  crocus = "${path.module}/../../apps/crocus"

  # Read from its files, so that a new page is never forgotten.
  crocus_paths = concat(
    ["/", "/assets/*", "/_serverFn/*"],
    [for file in fileset("${local.crocus}/src/routes", "*.tsx") : "/${trimsuffix(file, ".tsx")}" if !contains(["__root.tsx", "index.tsx", "healthz.tsx"], file)],
    [for file in fileset("${local.crocus}/public", "**") : "/${file}"],
  )
  kratos_paths = ["/self-service/*", "/sessions", "/sessions/*", "/schemas", "/schemas/*", "/.well-known/ory/*"]
  hydra_paths = [
    "/oauth2/*", "/userinfo", "/credentials", "/.well-known/jwks.json",
    "/.well-known/openid-configuration", "/.well-known/oauth-authorization-server",
  ]

  identity_origin = "https://${google_cloud_run_v2_service.identity.name}-${data.google_project.this.number}.${var.region}.run.app"
}

module "edge" {
  source = "../modules/edge"

  name          = "identity"
  hostnames     = [local.login_host, local.oauth_host]
  origin_secret = random_password.edge.result
  routes = [
    # Apps send people here with a challenge, and who has signed in has cookies.
    { hosts = [local.login_host], paths = ["/", "/login"], strangers = true, redirect = "https://${var.domain}/" },
    { hosts = [local.login_host], paths = concat(local.crocus_paths, local.kratos_paths), origin = local.identity_origin },
    { hosts = [local.oauth_host], paths = local.hydra_paths, origin = local.identity_origin },
  ]
  cloudflare_account_id = var.cloudflare_account_id
  cloudflare_zone_id    = var.cloudflare_zone_id
}
