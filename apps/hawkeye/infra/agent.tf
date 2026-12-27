# What lets the API call the agent: a proxy token of Modal, that opens its web
# functions and nothing else. The state doesn't hold it. Without an agent, its
# page says that it isn't switched on.

locals {
  has_agent = var.agent_url != ""
  # Through the resources, so that the service starts after them.
  agent_secrets = flatten([
    for version in google_secret_manager_secret_version.agent_token : [
      for member in google_secret_manager_secret_iam_member.agent_token : "AGENT_TOKEN"
    ]
  ])
}

resource "google_secret_manager_secret" "agent_token" {
  count     = local.has_agent ? 1 : 0
  secret_id = "hawkeye-AGENT_TOKEN"

  replication {
    user_managed {
      replicas { location = var.region }
    }
  }
}

resource "google_secret_manager_secret_version" "agent_token" {
  count                  = local.has_agent ? 1 : 0
  secret                 = google_secret_manager_secret.agent_token[0].id
  secret_data_wo         = var.agent_token
  secret_data_wo_version = var.agent_token_version
}

resource "google_secret_manager_secret_iam_member" "agent_token" {
  count     = local.has_agent ? 1 : 0
  secret_id = google_secret_manager_secret.agent_token[0].id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:hawkeye-app@${var.project_id}.iam.gserviceaccount.com"
}

# What proves to the API that a call comes through our edge.
resource "random_password" "edge" {
  length  = 48
  special = false
}
