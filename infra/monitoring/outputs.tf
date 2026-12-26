output "dashboard_urls" {
  description = "The dashboards."
  value       = [grafana_dashboard.uptime.url, grafana_dashboard.billing.url]
}
