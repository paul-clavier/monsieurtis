variable "app" {
  description = "The app's id in `infra/cloud`: whose identity and secrets the service uses."
  type        = string
}

variable "name" {
  description = "Name of the service, e.g. `linlin-server`."
  type        = string
}

variable "image" {
  description = "Image to run, from our registry, with an immutable tag: `linlin-server:<commit>`."
  type        = string
}

variable "port" {
  description = "Port the container listens on. It also gets it as PORT."
  type        = number
  default     = 8000
}

variable "health_path" {
  description = "Answers 200 once the app is ready for calls."
  type        = string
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

variable "migrate_image" {
  description = "Image that migrates the database, then exits. Run before each new version."
  type        = string
  default     = null
}

variable "migrate_secrets" {
  description = "Same as `secrets`, for the migration."
  type        = list(string)
  default     = ["DATABASE_URL"]
}

variable "memory" {
  description = "Memory of an instance."
  type        = string
  default     = "512Mi"
}

variable "max_instances" {
  description = "How many instances may run at once."
  type        = number
  default     = 2
}

variable "timeout_seconds" {
  description = "How long a call may take."
  type        = number
  default     = 300
}

variable "project_id" {
  description = "Google Cloud project."
  type        = string
}

variable "region" {
  description = "Google Cloud region."
  type        = string
}
