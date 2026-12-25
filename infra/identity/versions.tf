terraform {
  required_version = ">= 1.11"

  required_providers {
    google     = { source = "hashicorp/google", version = "~> 8.12" }
    cloudflare = { source = "cloudflare/cloudflare", version = "~> 5.30" }
    random     = { source = "hashicorp/random", version = "~> 3.6" }
  }
}

provider "google" {
  project = var.project_id
  region  = var.region
}

# CLOUDFLARE_API_TOKEN
provider "cloudflare" {}
