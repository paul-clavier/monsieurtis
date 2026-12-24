variable "civo_region" {
  description = "Civo region the cluster lives in."
  type        = string
  default     = "FRA1"
}

variable "civo_token" {
  description = "Civo API token, to read the cluster's kubeconfig (TF_VAR_civo_token; same token as the provider's CIVO_TOKEN)."
  type        = string
  sensitive   = true
}

variable "cluster_name" {
  description = "Name of the managed k3s cluster as shown in the Civo dashboard. Must match infra/cloud's cluster_name."
  type        = string
  default     = "monsieurtis"
}

variable "namespace" {
  description = "Kubernetes namespace for the identity stack."
  type        = string
  default     = "identity"
}

variable "domain" {
  description = "Base apex domain (e.g. monsieurtis.com). Subdomains derived: login.<domain> (human-facing identity UI), oauth.<domain> (OIDC issuer + JWKS)."
  type        = string
}

variable "postgres_password" {
  description = "Password for the postgres `postgres` superuser. Used by all three Ory services."
  type        = string
  sensitive   = true
}

variable "postgres_storage_size" {
  description = "PVC size for the shared Postgres. Must fit inside the Civo volume quota."
  type        = string
  default     = "5Gi"
}

variable "kratos_cookie_secret" {
  description = "Kratos session cookie signing secret (>=32 chars)."
  type        = string
  sensitive   = true
}

variable "kratos_cipher_secret" {
  description = "Kratos cipher secret for secret rotation (>=32 chars, exactly 32 for AES-256)."
  type        = string
  sensitive   = true
}

variable "hydra_system_secret" {
  description = "Hydra system secret for JWK/cookie encryption (>=16 chars)."
  type        = string
  sensitive   = true
}

variable "google_oauth_client_id" {
  description = "Google Cloud OAuth 2.0 client ID, used by Kratos as a social OIDC provider."
  type        = string
  sensitive   = true
}

variable "google_oauth_client_secret" {
  description = "Google Cloud OAuth 2.0 client secret."
  type        = string
  sensitive   = true
}

variable "smtp_connection_uri" {
  description = "SMTP DSN for Kratos courier (e.g. smtps://user:pass@host:465). Use `smtp://mailslurper.identity.svc:1025?disable_starttls=true` for dev."
  type        = string
  default     = "smtp://mailslurper.identity.svc.cluster.local:1025?disable_starttls=true"
  sensitive   = true
}

variable "smtp_from_address" {
  description = "From address used on outgoing identity emails."
  type        = string
  default     = "no-reply@monsieurtis.com"
}

variable "crocus_image" {
  description = "Container image for the Crocus app (login/consent UI). Built+pushed from apps/crocus."
  type        = string
  default     = "ghcr.io/paul-clavier/crocus:latest"
}

variable "registered_apps" {
  description = <<-EOT
    OAuth2 clients to register in Hydra.

    - `type = "public"`     SPA / mobile / any client that cannot keep a secret.
                            Authenticates via PKCE; no client_secret is minted.
    - `type = "confidential"` Server-side client. A random client_secret is generated
                            and stored in a K8s Secret `hydra-client-<id>` for the
                            app to mount.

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
    type                      = string
    redirect_uris             = list(string)
    post_logout_redirect_uris = optional(list(string), [])
    scopes                    = optional(string, "openid offline_access profile email")
    gated                     = optional(bool, true)
  }))
  default = {
    linlin = {
      type = "public"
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
      type = "public"
      redirect_uris = [
        "https://claude.ai/api/mcp/auth_callback",
        "https://claude.com/api/mcp/auth_callback",
        "http://localhost:54217/callback",
      ]
    }
    # Kuma, the desktop app: the sign-in runs in the user's browser and comes
    # back to a port of their computer (RFC 8252).
    kuma = {
      type          = "public"
      redirect_uris = ["http://localhost:54218/auth/callback"]
    }
  }
  validation {
    condition     = alltrue([for c in var.registered_apps : contains(["public", "confidential"], c.type)])
    error_message = "Each registered app must declare type = \"public\" or \"confidential\"."
  }
}

variable "user_groups" {
  description = <<-EOT
    Keto user groups. Each entry becomes a `team:<name>` in Keto. Members of a
    group get access to the apps listed in `apps`. Use `["*"]` to grant access
    to every gated app.

    The owner is NOT modelled here — they have direct tuples generated by
    the reconcile Job from `local.owner_email` in `keto.tf`.
    Public (non-gated) apps cannot appear in `apps`; access is unrestricted by
    construction.

    Source of truth: this variable is materialised into Keto by the reconcile
    Job on every `tofu apply`. Tuples removed from here are deleted from Keto.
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

# Chart versions are pinned to avoid surprise upgrades.
variable "chart_versions" {
  description = "Helm chart versions for the identity stack."
  type = object({
    cloudnative_pg = string
    kratos         = string
    hydra          = string
    keto           = string
  })
  default = {
    cloudnative_pg = "0.28.2"
    kratos         = "0.59.0"
    hydra          = "0.62.0"
    keto           = "0.45.0"
  }
}
