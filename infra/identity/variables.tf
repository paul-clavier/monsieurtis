variable "project_id" {
  description = "Google Cloud project, created by infra/bootstrap."
  type        = string
  default     = "monsieurtis-498621"
}

variable "region" {
  description = "Google Cloud region: the one of infra/cloud."
  type        = string
  default     = "europe-west1"
}

variable "image_tag" {
  description = "Tag of the images to deploy. Set by the workflow."
  type        = string
}

variable "cloudflare_account_id" {
  description = "Cloudflare account."
  type        = string
}

variable "cloudflare_zone_id" {
  description = "Cloudflare zone of the domain."
  type        = string
}

variable "owner_email" {
  description = "Who has every right. Applied once this person has signed up: see `setup_run`."
  type        = string
  default     = "plclavier@gmail.com"
}

variable "setup_run" {
  description = "Change it to run the setup again with nothing else to deploy, e.g. after the owner signed up."
  type        = string
  default     = "1"
}

variable "secrets_version" {
  description = "Add 1 after a secret changed in 1Password, or it isn't written again."
  type        = number
  default     = 1
}

variable "domain" {
  description = "The domain. image/config has its hostnames too."
  type        = string
  default     = "monsieurtis.com"
}

variable "kratos_cookie_secret" {
  description = "Kratos session cookie signing secret (>=32 chars)."
  type        = string
  sensitive   = true
  ephemeral   = true
}

variable "kratos_cipher_secret" {
  description = "Kratos cipher secret for secret rotation (>=32 chars, exactly 32 for AES-256)."
  type        = string
  sensitive   = true
  ephemeral   = true
}

variable "hydra_system_secret" {
  description = "Hydra system secret for JWK/cookie encryption (>=16 chars)."
  type        = string
  sensitive   = true
  ephemeral   = true
}

variable "google_oauth_client_id" {
  description = "Google Cloud OAuth 2.0 client ID, used by Kratos as a social OIDC provider."
  type        = string
  sensitive   = true
  ephemeral   = true
}

variable "google_oauth_client_secret" {
  description = "Google Cloud OAuth 2.0 client secret."
  type        = string
  sensitive   = true
  ephemeral   = true
}

variable "smtp_connection_uri" {
  description = "Where Kratos sends its emails: smtps://user:password@host:465."
  type        = string
  sensitive   = true
  ephemeral   = true
}

variable "registered_apps" {
  description = <<-EOT
    OAuth2 clients to register in Hydra, by id. All are public: they prove
    themselves with PKCE, and there is no secret to keep. This is the only place
    where a client is registered: one that is removed here is deleted.

    - `gated = true`  (default) The app requires a Keto `app:<id>#access` tuple
                                for a user to log in. Members of an allowed
                                group, or the owner, get access.
    - `gated = false`           Anyone with a valid Kratos session can log in
                                (e.g. harley). No Keto tuples are written for
                                the app.

    - `post_logout_redirect_uris` Where Hydra may send the browser after an
                            RP-initiated logout (`/oauth2/sessions/logout`
                            with `post_logout_redirect_uri` + `id_token_hint`).
                            Defaults to none: Hydra then shows its own
                            post-logout page.

    Resource servers (APIs that only validate access tokens) are NOT OAuth clients
    and do not belong here — they just trust Hydra's JWKS at `https://<oauth_host>/.well-known/jwks.json`.
  EOT
  type = map(object({
    redirect_uris             = list(string)
    post_logout_redirect_uris = optional(list(string), [])
    scopes                    = optional(string, "openid offline_access profile email")
    gated                     = optional(bool, true)
  }))
  default = {
    linlin = {
      # localhost:3000: the Vite dev server (`tis linlin up`) signs in against
      # production too.
      redirect_uris = [
        "https://linlin.monsieurtis.com/auth/callback",
        "http://localhost:3000/auth/callback",
      ]
      post_logout_redirect_uris = [
        "https://linlin.monsieurtis.com/",
        "http://localhost:3000/",
      ]
    }
    # Linlin's MCP endpoint (`https://linlin.monsieurtis.com/api/mcp`), for
    # any MCP client given this client ID: a claude.ai custom connector, or
    # Claude Code (`claude mcp add --client-id linlin-mcp --callback-port
    # 54217`). Public + PKCE. linlin-server accepts its tokens on /api/mcp
    # only.
    linlin-mcp = {
      redirect_uris = [
        "https://claude.ai/api/mcp/auth_callback",
        "https://claude.com/api/mcp/auth_callback",
        "http://localhost:54217/callback",
      ]
    }
    # Kuma, the desktop app: the sign-in runs in the user's browser and comes
    # back to a port of their computer (RFC 8252). The other address is the
    # download of the app, on its site.
    kuma = {
      redirect_uris = [
        "http://localhost:54218/auth/callback",
        "https://kuma.monsieurtis.com/download/callback",
      ]
    }
  }
}

variable "user_groups" {
  description = <<-EOT
    Keto user groups. Each entry becomes a `team:<name>` in Keto. Members of a
    group get access to the apps listed in `apps`. Use `["*"]` to grant access
    to every gated app.

    The owner is NOT modelled here — they have direct tuples generated by
    the setup job from `var.owner_email`.
    Public (non-gated) apps cannot appear in `apps`; access is unrestricted by
    construction.

    Source of truth: the setup job writes it to Keto whenever it changes. Tuples removed from here are deleted from Keto.
  EOT
  type = map(object({
    apps       = list(string)
    member_ids = optional(list(string), [])
  }))
  default = {
    monsieurtis_friends = { apps = ["*"] }
    linlin_user         = { apps = ["linlin", "linlin-mcp"] }
  }
  validation {
    condition     = alltrue([for name in keys(var.user_groups) : can(regex("^[a-z0-9_-]+$", name))])
    error_message = "Group names must match [a-z0-9_-]+ — valid Keto object identifiers."
  }
}

