variable "project_id" {
  description = "Google Cloud project. Its id is unique in the world, and can't be changed."
  type        = string
  default     = "monsieurtis-498621"
}

variable "gemini_project_id" {
  description = "Google Cloud project of the Gemini keys, made by AI Studio. Without billing, so that Gemini stays free."
  type        = string
  default     = "gen-lang-client-0563258841"
}

variable "region" {
  description = "Google Cloud region: the one of infra/cloud."
  type        = string
  default     = "europe-west1"
}

variable "billing_account" {
  description = "Id of the Google billing account (`gcloud billing accounts list`)."
  type        = string
}

variable "monthly_budget" {
  description = "Monthly amount to be warned about, in the billing account's currency."
  type        = number
  default     = 10
}

variable "cloudflare_account_id" {
  description = "Cloudflare account."
  type        = string
}

variable "github_repository_id" {
  description = "The repository that deploys (`gh api repos/paul-clavier/monsieurtis --jq .id`)."
  type        = string
  default     = "1191071995"
}
