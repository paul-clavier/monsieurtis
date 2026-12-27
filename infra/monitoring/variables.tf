variable "project_id" {
  description = "Google Cloud project, created by infra/bootstrap."
  type        = string
  default     = "monsieurtis-498621"
}

variable "gemini_project_id" {
  description = "Google Cloud project of the Gemini keys, made by AI Studio. Without billing, so that Gemini stays free."
  type        = string
  default     = "gen-lang-client-0563258841"
}

variable "region" {
  description = "Google Cloud region of the job that reads the providers' usage."
  type        = string
  default     = "europe-west1"
}

variable "image_tag" {
  description = "Tag of the image to deploy. Set by the workflow."
  type        = string
}

variable "neon_projects" {
  description = "Neon project of each app, from the address of its page in Neon's console."
  type        = map(string)
  default = {
    identity = "autumn-unit-93651688"
    kuma     = "orange-sunset-85691591"
    linlin   = "delicate-darkness-91636484"
    hawkeye  = "summer-shape-73824123"
  }
}

variable "neon_usage_keys" {
  description = "Neon key of each app, limited to its project (see BOOTSTRAP.md). An app without one is left out."
  type        = map(string)
  default     = {}
  sensitive   = true
  validation {
    condition     = alltrue([for app in keys(var.neon_usage_keys) : contains(keys(var.neon_projects), app)])
    error_message = "Each key needs its project in `neon_projects`."
  }
}

variable "modal_token_id" {
  description = "Modal token to read its costs with (see BOOTSTRAP.md). Without it, Modal is left out."
  type        = string
  default     = ""
  sensitive   = true
}

variable "modal_token_secret" {
  description = "Secret of `modal_token_id`."
  type        = string
  default     = ""
  sensitive   = true
}

variable "grafana_cloud_access_policy_token" {
  description = "Grafana Cloud access policy token this root manages the stack with. Scopes in BOOTSTRAP.md."
  type        = string
  sensitive   = true
}

variable "grafana_cloud_stack_slug" {
  description = "Slug of the Grafana Cloud stack: the `<slug>` of https://<slug>.grafana.net."
  type        = string
  default     = "monsieurtis"
}

variable "alert_email" {
  description = "Mailbox the alerts are sent to."
  type        = string
  default     = "tis.monsieurtis@gmail.com"
}

variable "uptime_probe" {
  description = "Public Synthetic Monitoring probe the checks run from. One only: each extra probe multiplies the executions."
  type        = string
  default     = "Frankfurt"
}

variable "uptime_checks" {
  description = <<-EOT
    Addresses opened from outside every 5 minutes, by name.

    Only files of a site, that a Worker serves by itself. An address that
    reaches a service (`/api`, all of `login.` and `oauth.`) would keep it and
    its database awake all month, past what is free.
  EOT
  type        = map(string)
  default = {
    homepage = "https://monsieurtis.com/"
    ennies   = "https://ennies.monsieurtis.com/"
    hawkeye  = "https://hawkeye.monsieurtis.com/"
    kuma     = "https://kuma.monsieurtis.com/"
    linlin   = "https://linlin.monsieurtis.com/"
  }
  validation {
    condition     = alltrue([for url in values(var.uptime_checks) : !can(regex("^https://(login|oauth|api-[a-z]+)\\.|/(api|webhooks|routines|releases|download)(/|$)", url))])
    error_message = "An uptime check must not wake a service: only the files of a site."
  }
  validation {
    condition     = length(var.uptime_checks) <= 10
    error_message = "More than 10 checks would leave the Grafana Cloud free tier (100k executions a month)."
  }
}

variable "uptime_api_url" {
  description = "Address of the uptime checks' service, for the stack's region: Paris. The provider guesses one that doesn't exist. The others are at https://grafana.com/docs/grafana-cloud/testing/synthetic-monitoring/set-up/set-up-private-probes/"
  type        = string
  default     = "https://synthetic-monitoring-api-eu-west-8.aws-eu-west-3-0.grafana.net"
}
