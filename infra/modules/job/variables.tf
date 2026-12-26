variable "app" {
  description = "The app's id in `infra/cloud`: whose identity and secrets the job uses."
  type        = string
}

variable "name" {
  description = "Name of the job, e.g. `hawkeye-import`."
  type        = string
}

variable "image" {
  description = "Image to run, from our registry, with an immutable tag: `hawkeye-server:<commit>`."
  type        = string
}

variable "args" {
  description = "Arguments for the image."
  type        = list(string)
  default     = []
}

variable "schedule" {
  description = "When it runs, as a cron in UTC. Never by itself by default."
  type        = string
  default     = null
}

variable "on_deploy" {
  description = "Whether a new image runs it: `wait` for its success, only `start` it, or null."
  type        = string
  default     = null
  validation {
    condition     = var.on_deploy == null || contains(["wait", "start"], coalesce(var.on_deploy, "wait"))
    error_message = "`on_deploy` is \"wait\", \"start\" or null."
  }
}

variable "env" {
  description = "Environment variables that aren't secret."
  type        = map(string)
  default     = {}
}

variable "secrets" {
  description = "Environment variables read from the app's landing zone, e.g. [\"DATABASE_URL\"]."
  type        = list(string)
  default     = []
}

variable "memory" {
  description = "Memory of the container."
  type        = string
  default     = "512Mi"
}

variable "timeout_seconds" {
  description = "How long a run may take. It is paid by the second."
  type        = number
  default     = 600
}

variable "max_retries" {
  description = "How many times a failed run starts again."
  type        = number
  default     = 1
}

variable "project_id" {
  description = "Google Cloud project."
  type        = string
}

variable "region" {
  description = "Google Cloud region."
  type        = string
}
