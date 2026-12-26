# Google has no API for its costs, but the budget publishes the total of the
# month several times a day. A job of infra/monitoring reads it for Grafana.
# Here because GitHub can't touch the billing.

resource "google_pubsub_topic" "budget" {
  project = google_project.this.project_id
  name    = "budget"

  depends_on = [google_project_service.this]
}

# Google's own account for budgets.
resource "google_pubsub_topic_iam_member" "budget" {
  project = google_project.this.project_id
  topic   = google_pubsub_topic.budget.name
  role    = "roles/pubsub.publisher"
  member  = "serviceAccount:billing-budget-alert@system.gserviceaccount.com"
}

resource "google_pubsub_subscription" "budget" {
  project = google_project.this.project_id
  name    = "budget-usage"
  topic   = google_pubsub_topic.budget.id

  # Never, even if the job stops for a month.
  expiration_policy { ttl = "" }
}

resource "google_service_account" "usage" {
  project      = google_project.this.project_id
  account_id   = "usage-reader"
  display_name = "Reads the costs and usage of the providers"

  depends_on = [google_project_service.this]
}

resource "google_pubsub_subscription_iam_member" "usage" {
  project      = google_project.this.project_id
  subscription = google_pubsub_subscription.budget.name
  role         = "roles/pubsub.subscriber"
  member       = google_service_account.usage.member
}
