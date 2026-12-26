# The secrets that aren't in the landing zone, as they come from people: from
# 1Password, through GitHub. The state doesn't hold them.

locals {
  # Name of the secret => the variable. Their values are `ephemeral` below.
  secret_names = toset([
    "SECRETS_COOKIE",
    "SECRETS_CIPHER",
    "SECRETS_SYSTEM",
    "SMTP_CONNECTION_URI",
    "GOOGLE_CLIENT_ID",
    "GOOGLE_CLIENT_SECRET",
  ])
  # What the containers get from Secret Manager: from the landing zone too.
  dsn_names = toset(["KRATOS_DSN", "HYDRA_DSN", "KETO_DSN"])
}

resource "google_secret_manager_secret" "this" {
  for_each  = local.secret_names
  secret_id = "identity-${each.key}"

  replication {
    user_managed {
      replicas { location = var.region }
    }
  }
}

resource "google_secret_manager_secret_version" "this" {
  for_each = local.secret_names

  secret = google_secret_manager_secret.this[each.key].id
  secret_data_wo = {
    SECRETS_COOKIE       = var.kratos_cookie_secret
    SECRETS_CIPHER       = var.kratos_cipher_secret
    SECRETS_SYSTEM       = var.hydra_system_secret
    SMTP_CONNECTION_URI  = var.smtp_connection_uri
    GOOGLE_CLIENT_ID     = var.google_oauth_client_id
    GOOGLE_CLIENT_SECRET = var.google_oauth_client_secret
  }[each.key]
  secret_data_wo_version = var.secrets_version
}

resource "google_secret_manager_secret_iam_member" "this" {
  for_each  = local.secret_names
  secret_id = google_secret_manager_secret.this[each.key].id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${local.account}"
}

# What proves to the proxy that a call comes through our edge.
resource "random_password" "edge" {
  length  = 48
  special = false
}

# What proves to Crocus that Hydra is the one asking about a token: Crocus has
# public pages too, on the same port.
resource "random_password" "token_hook" {
  length  = 48
  special = false
}
