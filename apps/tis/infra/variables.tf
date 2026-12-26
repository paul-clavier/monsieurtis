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


variable "apps" {
  description = "The apps behind the gateway: their id, and the address whose `/api/openapi.json` lists their operations."
  type        = list(object({ id = string, url = string }))
  default     = [{ id = "linlin", url = "https://linlin.monsieurtis.com" }]
}
