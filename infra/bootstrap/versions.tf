terraform {
  required_version = ">= 1.11"

  required_providers {
    google     = { source = "hashicorp/google", version = "~> 8.12" }
    cloudflare = { source = "cloudflare/cloudflare", version = "~> 5.30" }
  }
}

# As you, with `gcloud auth application-default login`.
provider "google" {}

# Budgets want a project to count the calls on. Not by default: on the very
# first run, the project isn't there yet.
provider "google" {
  alias                 = "in_project"
  billing_project       = var.project_id
  user_project_override = true
}

# CLOUDFLARE_API_TOKEN
provider "cloudflare" {}
