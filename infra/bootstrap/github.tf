# How GitHub deploys here, without a key to store or to leak: Google trusts the
# identity that GitHub signs for each job, for this repository, and only in its
# `production` environment, which only the *_main branches can use.

resource "google_iam_workload_identity_pool" "github" {
  project                   = google_project.this.project_id
  workload_identity_pool_id = "github"

  depends_on = [google_project_service.this]
}

resource "google_iam_workload_identity_pool_provider" "github" {
  project                            = google_project.this.project_id
  workload_identity_pool_id          = google_iam_workload_identity_pool.github.workload_identity_pool_id
  workload_identity_pool_provider_id = "github"
  attribute_mapping = {
    "google.subject"          = "assertion.sub"
    "attribute.repository_id" = "assertion.repository_id"
  }
  # By id: a name could be taken by someone else after a rename.
  attribute_condition = "assertion.repository_id == '${var.github_repository_id}' && assertion.environment == 'production'"

  oidc { issuer_uri = "https://token.actions.githubusercontent.com" }
}

resource "google_service_account" "deployer" {
  project      = google_project.this.project_id
  account_id   = "github-deployer"
  display_name = "Deploys from GitHub Actions"

  depends_on = [google_project_service.this]
}

resource "google_service_account_iam_member" "deployer" {
  service_account_id = google_service_account.deployer.name
  role               = "roles/iam.workloadIdentityUser"
  member             = "principalSet://iam.googleapis.com/${google_iam_workload_identity_pool.github.name}/attribute.repository_id/${var.github_repository_id}"
}

# What the roots create, and no more: it can't change who has access to the
# project, nor its billing.
resource "google_project_iam_member" "deployer" {
  for_each = toset([
    "roles/browser",
    "roles/cloudscheduler.admin",
    "roles/cloudtasks.admin",
    "roles/iam.serviceAccountAdmin",
    "roles/iam.serviceAccountUser",
    "roles/run.admin",
    "roles/secretmanager.admin",
    "roles/serviceusage.serviceUsageConsumer",
  ])

  project = google_project.this.project_id
  role    = each.key
  member  = google_service_account.deployer.member
}
