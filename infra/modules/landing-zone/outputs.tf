output "backup_schedule" {
  description = "When its databases are backed up."
  value       = one(google_cloud_scheduler_job.backup[*].schedule)
}
