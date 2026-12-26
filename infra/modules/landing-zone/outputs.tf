output "neon_project_id" {
  description = "The app's Neon project, or null without databases."
  value       = one(neon_project.app[*].id)
}
