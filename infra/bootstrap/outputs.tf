output "google_workload_identity_provider" {
  description = "For `google-github-actions/auth`: GOOGLE_WORKLOAD_IDENTITY_PROVIDER in 1Password."
  value       = google_iam_workload_identity_pool_provider.github.name
}

output "google_deployer" {
  description = "For `google-github-actions/auth`: GOOGLE_DEPLOYER in 1Password."
  value       = google_service_account.deployer.email
}

output "state_access_key_id" {
  description = "AWS_ACCESS_KEY_ID in 1Password."
  value       = cloudflare_account_token.state.id
  sensitive   = true
}

output "state_secret_access_key" {
  description = "AWS_SECRET_ACCESS_KEY in 1Password."
  value       = sha256(cloudflare_account_token.state.value)
  sensitive   = true
}
