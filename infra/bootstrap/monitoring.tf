# What Grafana reads the project's metrics and logs as: read only, and no
# access to secrets, databases or images. It is here because GitHub can't give
# access to the project. The key is made by infra/monitoring.
resource "google_service_account" "grafana" {
  project      = google_project.this.project_id
  account_id   = "grafana-reader"
  display_name = "Grafana Cloud (reads metrics and logs)"

  depends_on = [google_project_service.this]
}

resource "google_project_iam_member" "grafana" {
  for_each = toset(["roles/logging.viewer", "roles/monitoring.viewer"])

  project = google_project.this.project_id
  role    = each.key
  member  = google_service_account.grafana.member
}

# Keys of this account only. It holds less than the deployer already does.
resource "google_service_account_iam_member" "grafana_key" {
  service_account_id = google_service_account.grafana.name
  role               = "roles/iam.serviceAccountKeyAdmin"
  member             = google_service_account.deployer.member
}
