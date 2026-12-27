variable "name" {
  description = "Name of the Worker, usually the app's id."
  type        = string
}

variable "hostnames" {
  description = "Public hostnames, e.g. [\"linlin.monsieurtis.com\"]. One level under the domain: the free certificate covers no more."
  type        = list(string)
}

variable "site_directory" {
  description = "Folder of the built site. Without it, only `routes` answer."
  type        = string
  default     = null
}

variable "single_page_app" {
  description = "Whether an unknown path gets the site's index.html, for a router in the browser."
  type        = bool
  default     = false
}

variable "site_headers" {
  description = "Headers of the site's files, in the format of a `_headers` file."
  type        = string
  default     = <<-EOT
    /assets/*
      Cache-Control: public, max-age=31536000, immutable
  EOT
}

variable "routes" {
  description = <<-EOT
    What goes to a service rather than to the site. The first match wins.

    - `origin`    The service's address: `module.<service>.url`.
    - `redirect`  Or an address to send the visitor to, without waking a service.
    - `paths`     Exact (`/api`), or everything under one (`/api/*`).
    - `hosts`     Only for these hostnames. All of them by default.
    - `pages`     The paths are pages of the site. The service says what is in each, at
                  this path (`/api/pages?path=…`), for search engines and before the
                  scripts run: `status`, `title`, `description`, `url`, `isIndexed`,
                  `jsonLd` and `content`. Without an answer, the page is as it was built.
    - `strangers` Only for visits with neither cookies nor a query. No by default.
  EOT
  type = list(object({
    origin    = optional(string)
    redirect  = optional(string)
    paths     = list(string)
    hosts     = optional(list(string))
    pages     = optional(string)
    strangers = optional(bool, false)
  }))
  default = []

  validation {
    condition     = alltrue([for r in var.routes : (r.origin == null) != (r.redirect == null)])
    error_message = "A route has either an `origin` or a `redirect`."
  }
}

variable "origin_secret" {
  description = "Sent as `X-Edge-Secret`, for a service that only takes calls from here."
  type        = string
  default     = null
  sensitive   = true
}

variable "cloudflare_account_id" {
  description = "Cloudflare account."
  type        = string
}

variable "cloudflare_zone_id" {
  description = "Zone of the hostnames."
  type        = string
}
