variable "app" {
  description = "The app's id. It names everything here."
  type        = string
}

variable "databases" {
  description = "Its Postgres databases: name => the environment variable that gets the address."
  type        = map(string)
  default     = {}
}

variable "reader" {
  description = "A role that only reads, `<app>_reader`: which database, and the environment variable that gets its address. The app's migration makes it, and says what it can read."
  type        = object({ database = string, env = string })
  default     = null
}

variable "bucket" {
  description = "Whether it has an R2 bucket, named after it. Its databases are then backed up there, in `dbBackup/`."
  type        = bool
  default     = false
}

variable "backup_schedule" {
  description = "When its databases are backed up, as a cron in UTC."
  type        = string
  default     = "0 3 * * *"
}

variable "backup_days" {
  description = "How long a backup is kept. Longer than the time between two."
  type        = number
  default     = 7
}

variable "credentials_version" {
  description = "Add 1 to write the keys to Secret Manager again, after they were changed."
  type        = number
  default     = 1
}

variable "backup_image" {
  description = "Image of the nightly dump (infra/cloud/backup)."
  type        = string
}

variable "region" {
  description = "Google Cloud region."
  type        = string
}

variable "neon_region" {
  description = "Neon region, close to `region`."
  type        = string
}

variable "neon_org_id" {
  description = "Neon organization that owns the project."
  type        = string
}

variable "cloudflare_account_id" {
  description = "Cloudflare account that owns the bucket."
  type        = string
}
