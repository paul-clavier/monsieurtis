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
  description = "Cloudflare account: it is in the address of the bucket."
  type        = string
}

variable "cloudflare_zone_id" {
  description = "Cloudflare zone of the domain."
  type        = string
}

variable "agent_url" {
  description = "Where the agent answers, given by Modal. Set by the workflow. Empty: no agent."
  type        = string
  default     = ""
}

variable "agent_token" {
  description = "Proxy token of Modal that opens the agent: `<id>.<secret>`."
  type        = string
  default     = ""
  sensitive   = true
  ephemeral   = true
}

variable "agent_token_version" {
  description = "Add 1 after the token was changed."
  type        = number
  default     = 1
}
