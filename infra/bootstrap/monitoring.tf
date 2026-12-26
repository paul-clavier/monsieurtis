# Lets GitHub give Grafana's account its access (infra/monitoring/google.tf):
# to read metrics and logs, and no other role. Without the condition, the
# deployer could make itself owner of the project.
resource "google_project_iam_member" "deployer_grants_reading" {
  project = google_project.this.project_id
  role    = "roles/resourcemanager.projectIamAdmin"
  member  = google_service_account.deployer.member

  condition {
    title       = "only_read_metrics_and_logs"
    description = "Can only give or remove these two roles."
    expression  = "api.getAttribute('iam.googleapis.com/modifiedGrantsByRole', []).hasOnly(['roles/logging.viewer', 'roles/monitoring.viewer'])"
  }
}
