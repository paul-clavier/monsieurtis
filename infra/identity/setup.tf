# Runs before each new version: migrates the databases, registers the OAuth
# clients, and applies the access rights. See image/setup.ts.

locals {
  gated_apps = sort([for id, app in var.registered_apps : id if app.gated])
  # What the "*" of a group opens.
  shared_apps = [for id in local.gated_apps : id if !var.registered_apps[id].owner_only]

  desired = {
    clients = [
      for id, app in var.registered_apps : {
        client_id                  = id
        client_name                = id
        redirect_uris              = app.redirect_uris
        post_logout_redirect_uris  = app.post_logout_redirect_uris
        scope                      = app.scopes
        grant_types                = ["authorization_code", "refresh_token"]
        response_types             = ["code"]
        token_endpoint_auth_method = "none"
      }
    ]
    tuples = concat(
      flatten([
        for name, group in var.user_groups : [
          for id in group.member_ids : {
            namespace  = "team"
            object     = name
            relation   = "member"
            subject_id = "user:${id}"
          }
        ]
      ]),
      flatten([
        for name, group in var.user_groups : [
          for app in(contains(group.apps, "*") ? local.shared_apps : group.apps) : {
            namespace   = "app"
            object      = app
            relation    = "access"
            subject_set = { namespace = "team", object = name, relation = "member" }
          }
        ]
      ]),
      flatten([
        for name, group in var.user_groups : [
          for app in group.admin_of : {
            namespace   = "app"
            object      = app
            relation    = "admin"
            subject_set = { namespace = "team", object = name, relation = "member" }
          }
        ]
      ]),
    )
    owner = { email = var.owner_email, apps = local.gated_apps }
  }
}

resource "google_cloud_run_v2_job" "setup" {
  name                = "identity-setup"
  location            = var.region
  deletion_protection = false
  # Runs again when one of these changes, and the deploy waits for it.
  run_execution_token = substr(sha256(jsonencode([local.identity_image, local.desired, var.secrets_version, var.setup_run])), 0, 8)

  template {
    template {
      service_account = local.account
      max_retries     = 1
      timeout         = "600s"

      containers {
        image   = local.identity_image
        command = ["bun", "/setup.ts"]

        resources { limits = { cpu = "1", memory = "512Mi" } }

        env {
          name  = "DESIRED"
          value = jsonencode(local.desired)
        }

        dynamic "env" {
          for_each = merge(
            { for name in local.dsn_names : name => name },
            local.kratos_secrets,
            { SECRETS_SYSTEM = "SECRETS_SYSTEM" },
          )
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

  lifecycle {
    precondition {
      condition = alltrue(flatten([
        for group in values(var.user_groups) : [
          for app in group.apps : app == "*" || try(var.registered_apps[app].gated, false)
        ]
      ]))
      error_message = "user_groups.apps takes \"*\", or the id of a registered app that is gated."
    }
    precondition {
      condition = alltrue(flatten([
        for group in values(var.user_groups) : [
          for app in group.admin_of :
          try(var.registered_apps[app].gated, false) && (contains(group.apps, app) || contains(group.apps, "*"))
        ]
      ]))
      error_message = "user_groups.admin_of takes ids of gated apps that the group has access to."
    }
  }

  depends_on = [
    google_secret_manager_secret_version.this,
    google_secret_manager_secret_iam_member.this,
  ]
}
