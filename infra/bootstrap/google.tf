# It comes with an open network, but only once the Compute API is on: it isn't.
#trivy:ignore:GCP-0010
resource "google_project" "this" {
  project_id      = var.project_id
  name            = "MonsieurTis"
  billing_account = var.billing_account

  lifecycle { prevent_destroy = true }
}

resource "google_project_service" "this" {
  for_each = toset([
    "artifactregistry.googleapis.com",
    "billingbudgets.googleapis.com",
    "cloudresourcemanager.googleapis.com",
    "cloudscheduler.googleapis.com",
    "cloudtasks.googleapis.com",
    "iam.googleapis.com",
    "iamcredentials.googleapis.com",
    "logging.googleapis.com",
    "monitoring.googleapis.com",
    "pubsub.googleapis.com",
    "run.googleapis.com",
    "secretmanager.googleapis.com",
    "sts.googleapis.com",
  ])

  project            = google_project.this.project_id
  service            = each.key
  disable_on_destroy = false
}

# Google has no hard limit: this only warns, by email to the billing admins.
# What bounds the bill is `max_instances` of each service.
resource "google_billing_budget" "this" {
  provider        = google.in_project
  billing_account = var.billing_account
  display_name    = "MonsieurTis"

  budget_filter {
    projects = ["projects/${google_project.this.number}"]
  }

  amount {
    specified_amount { units = tostring(var.monthly_budget) }
  }

  dynamic "threshold_rules" {
    for_each = [0.2, 0.5, 1]
    content { threshold_percent = threshold_rules.value }
  }

  # Besides the emails: see usage.tf.
  all_updates_rule { pubsub_topic = google_pubsub_topic.budget.id }

  depends_on = [google_project_service.this]
}
