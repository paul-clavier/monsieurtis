################################
#          PLATFORM            #
################################
variable "project_id" {
  description = "Google Cloud project, created by infra/bootstrap."
  type        = string
  default     = "monsieurtis-498621"
}

variable "region" {
  description = "Google Cloud region. One of the cheaper ones."
  type        = string
  default     = "europe-west1"
}

variable "neon_region" {
  description = "Neon region, close to `region`."
  type        = string
  default     = "aws-eu-central-1"
}

variable "neon_org_id" {
  description = "Neon organization that owns the databases."
  type        = string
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

variable "domain" {
  description = "The domain."
  type        = string
  default     = "monsieurtis.com"
}

################################
#       EMAIL ROUTING.         #
################################
# Cloudflare Email Routing accepts inbound mail at `*@<var.domain>` on Cloudflare's MX
# servers and forwards each message to a verified destination mailbox. Outbound sending
# is handled separately by Resend (see infra/identity/BOOTSTRAP.md).
variable "email_routing_destination" {
  description = "Destination mailbox that receives forwarded mail. Confirmed once via the verification email Cloudflare sends after the first apply — forwarding silently drops mail until then."
  type        = string
  default     = "tis.monsieurtis@gmail.com"
}

variable "email_routing_aliases" {
  description = "Map of `local-part` → forwarded address. Each entry creates a Cloudflare Email Routing rule that forwards `<local>@<var.domain>` to the given address."
  type        = map(string)
  default = {
    support = "tis.monsieurtis@gmail.com"
  }
}

variable "email_routing_catch_all" {
  description = "Destination for the catch-all rule, applied to any `*@<var.domain>` not matched by `email_routing_aliases`. Set to `null` to disable the catch-all."
  type        = string
  default     = "tis.monsieurtis@gmail.com"
}

################################
#            APPS              #
################################
variable "apps" {
  description = <<-EOT
    What each app needs from the platform (see infra/APPS.md). The key is the
    app's id: it names its account, its secrets, its Neon project, its bucket.

    - `databases` Its Postgres databases: name => the environment variable that
                  gets the address.
    - `reader`    A second address of one of them, for a role that only reads:
                  `{ database, env }`. See the landing zone.
    - `bucket`    Whether it has an R2 bucket. Its databases are then backed up
                  there every night, under `dbBackup/`, and kept 7 days.
                  Required with `databases`: every database has a backup.
    - `backup`    When, as a cron in UTC, and how many days a backup is kept, if
                  not every night for 7 days. A dump reads the whole database,
                  and Neon stops a project past 5 GB read in a month. The alerts
                  of infra/monitoring must know about it.
    - `credentials_version` Add 1 after its keys were changed.
  EOT
  type = map(object({
    databases = optional(map(string), {})
    reader    = optional(object({ database = string, env = string }))
    bucket    = optional(bool, false)
    backup = optional(object({
      schedule = optional(string, "0 3 * * *")
      days     = optional(number, 7)
    }), {})
    credentials_version = optional(number, 1)
  }))
  default = {
    identity = {
      databases = { kratos = "KRATOS_DSN", hydra = "HYDRA_DSN", keto = "KETO_DSN" }
      bucket    = true
    }
    linlin = {
      databases = { linlin = "DATABASE_URL" }
      bucket    = true
    }
    # The bucket is for its backups, and the sessions of its users (`users/`),
    # encrypted by their Kuma.
    kuma = {
      databases = { kuma = "DATABASE_URL" }
      bucket    = true
    }
    # A dump reads 270 MB, so 8 GB a month if it was every night. Its bucket also
    # keeps the files that its database is made from (`raw/`).
    hawkeye = {
      databases = { hawkeye = "DATABASE_URL" }
      # For the queries that its agent writes.
      reader = { database = "hawkeye", env = "READER_DATABASE_URL" }
      bucket = true
      backup = { schedule = "0 3 * * 1", days = 28 }
    }
    # The MCP gateway: it keeps nothing.
    tis = {}
  }
  validation {
    condition     = alltrue([for app in keys(var.apps) : can(regex("^[a-z][a-z0-9-]{2,20}$", app))])
    error_message = "App ids must match ^[a-z][a-z0-9-]{2,20}$: they name accounts and buckets."
  }
  validation {
    condition     = alltrue([for app in values(var.apps) : app.reader == null || contains(keys(app.databases), try(app.reader.database, ""))])
    error_message = "A `reader` is for one of the app's databases."
  }
  validation {
    condition     = alltrue([for app in values(var.apps) : app.bucket || length(app.databases) == 0])
    error_message = "An app with databases needs `bucket = true`: its backups go there."
  }
}
