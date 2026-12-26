output "apps" {
  description = "The apps that have a landing zone."
  value       = keys(var.apps)
}
