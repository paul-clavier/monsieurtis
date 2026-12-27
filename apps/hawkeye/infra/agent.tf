# What lets the API call the agent: a proxy token of Modal, that opens its web
# functions and nothing else. The state doesn't hold it. Without an agent, its
# page says that it isn't switched on.

locals {
  has_agent = var.agent_url != ""
  # Through the resources, so that the service starts after them.
  agent_secrets = flatten([
    for version in google_secret_manager_secret_version.agent_headers : [
      for member in google_secret_manager_secret_iam_member.agent_headers : "AGENT_HEADERS"
    ]
  ])
}

resource "google_secret_manager_secret" "agent_headers" {
  count     = local.has_agent ? 1 : 0
  secret_id = "hawkeye-AGENT_HEADERS"

  replication {
    user_managed {
      replicas { location = var.region }
    }
  }
}

resource "google_secret_manager_secret_version" "agent_headers" {
  count  = local.has_agent ? 1 : 0
  secret = google_secret_manager_secret.agent_headers[0].id
  # The API sends them as they are: it doesn't know whose they are.
  secret_data_wo = jsonencode({
    "Modal-Key"    = var.agent_proxy_key
    "Modal-Secret" = var.agent_proxy_token
  })
  secret_data_wo_version = var.agent_proxy_version
}

resource "google_secret_manager_secret_iam_member" "agent_headers" {
  count     = local.has_agent ? 1 : 0
  secret_id = google_secret_manager_secret.agent_headers[0].id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:hawkeye-app@${var.project_id}.iam.gserviceaccount.com"
}

# Makes who asked a hash that nobody else can work out.
resource "random_password" "visitor" {
  length  = 48
  special = false
}

moved {
  from = random_password.edge
  to   = random_password.visitor
}
