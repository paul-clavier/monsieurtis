# The images of the apps. Here rather than in infra/cloud, whose first deploy
# already needs an image. Cloud Run only pulls from Google's registry or from
# Docker Hub, not from ghcr.
resource "google_artifact_registry_repository" "apps" {
  project       = google_project.this.project_id
  location      = var.region
  repository_id = "apps"
  format        = "DOCKER"

  # Storage is what costs here. Three versions are enough to go back.
  cleanup_policies {
    id     = "keep-recent"
    action = "KEEP"
    most_recent_versions { keep_count = 3 }
  }

  cleanup_policies {
    id     = "delete-old"
    action = "DELETE"
    condition { older_than = "604800s" }
  }

  depends_on = [google_project_service.this]
}

resource "google_artifact_registry_repository_iam_member" "deployer" {
  project    = google_project.this.project_id
  location   = var.region
  repository = google_artifact_registry_repository.apps.name
  role       = "roles/artifactregistry.writer"
  member     = google_service_account.deployer.member
}
