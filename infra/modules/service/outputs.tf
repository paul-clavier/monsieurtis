output "url" {
  description = "The service's own address. The public one is in front of it: see the `edge` module."
  value       = local.url
}

output "name" {
  description = "Name of the service."
  value       = google_cloud_run_v2_service.this.name
}
