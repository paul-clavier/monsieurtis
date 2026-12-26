# Plans with made up providers: no account, no secret.
mock_provider "google" {}

variables {
  image_tag             = "abc"
  cloudflare_account_id = "account"
}

run "plan" {
  command = plan

  assert {
    condition     = module.migrate.runs_on_deploy == "wait"
    error_message = "The deploy must wait for the migration."
  }
  assert {
    condition     = module.refresh.runs_on_deploy == null && module.import.runs_on_deploy == "start"
    error_message = "A deploy starts the whole import, and nothing else."
  }
  assert {
    condition     = module.migrate.schedule == null
    error_message = "A migration is for a deploy only."
  }
  # Neon gives 100 hours a month, and stays up 5 minutes after each run.
  assert {
    condition     = module.refresh.schedule == "0 5 * * *" && module.import.schedule == "0 4 1 * *"
    error_message = "More runs use up the free hours of the database: count them first."
  }
}
