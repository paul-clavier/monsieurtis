output "apps" {
  description = "The apps that have a landing zone."
  value       = keys(module.landing_zone)
}
