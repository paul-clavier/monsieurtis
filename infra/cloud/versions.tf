terraform {
  required_version = ">= 1.11"

  required_providers {
    google     = { source = "hashicorp/google", version = "~> 8.12" }
    cloudflare = { source = "cloudflare/cloudflare", version = "~> 5.30" }
    # In beta: an exact version, and read its changelog before a new one.
    neon = { source = "neondatabase/neon", version = "0.19.0-beta.5" }
  }
}

provider "google" {
  project = var.project_id
  region  = var.region
}

# CLOUDFLARE_API_TOKEN
provider "cloudflare" {}

# NEON_API_KEY
provider "neon" {}
