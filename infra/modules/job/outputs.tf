output "schedule" {
  description = "When it runs by itself."
  value       = var.schedule
}

output "runs_on_deploy" {
  description = "Whether a new image runs it."
  value       = var.on_deploy
}
