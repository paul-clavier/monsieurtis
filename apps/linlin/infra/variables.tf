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


variable "docs_domain" {
  description = <<-EOT
    The two TXT records that Fern's dashboard gives for docs-linlin.monsieurtis.com
    (Settings → Domains). They aren't secret. Without them, the name points
    nowhere: a name that points at Fern before it is ours there could be taken.
  EOT
  type        = object({ ownership = string, certificate = string })
  default     = null
}
