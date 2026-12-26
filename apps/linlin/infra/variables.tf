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
    The TXT records that Fern's dashboard gives for docs-linlin.monsieurtis.com
    (the docs site → Domains). They aren't secret. The one for the certificate
    only shows once the domain is verified. Without the first, the name points
    nowhere: a name that points at Fern before it is ours there could be taken.
  EOT
  type        = object({ ownership = string, certificate = optional(string) })
  default = {
    ownership   = "d5d51f8a-2a4a-4b86-9563-af1f3768d48c"
    certificate = "MGf6cL-PO6rHbtmY0bhE0Dufhn0TXQgAfvHiS5gr63E"
  }
}
