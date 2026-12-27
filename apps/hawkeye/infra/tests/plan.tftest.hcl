# Plans with made up providers: no account, no secret.
mock_provider "google" {
  mock_data "google_project" {
    defaults = { number = "123456789" }
  }
}
mock_provider "cloudflare" {}

variables {
  image_tag             = "abc"
  cloudflare_account_id = "account"
  cloudflare_zone_id    = "zone"
}

run "plan" {
  command = plan

  assert {
    condition     = module.server.url == "https://hawkeye-server-123456789.europe-west1.run.app"
    error_message = "Not the address that Cloud Run gives."
  }

  assert {
    condition     = module.refresh.runs_on_deploy == null && module.import.runs_on_deploy == "start"
    error_message = "A deploy starts the whole import, and nothing else."
  }
  assert {
    condition     = length(google_secret_manager_secret.agent_headers) == 0 && !contains(local.agent_secrets, "AGENT_HEADERS")
    error_message = "Without an agent, the API must still start."
  }
  # Neon gives 100 hours a month, and stays up 5 minutes after each run.
  assert {
    condition     = module.refresh.schedule == "0 5 * * *" && module.import.schedule == "0 4 1 * *"
    error_message = "More runs use up the free hours of the database: count them first."
  }
}

run "with_the_agent" {
  command = plan
  variables {
    agent_url         = "https://example--hawkeye-agent.modal.run"
    agent_proxy_key   = "wk-a"
    agent_proxy_token = "ws-b"
  }

  assert {
    condition     = one(google_secret_manager_secret.agent_headers).secret_id == "hawkeye-AGENT_HEADERS" && contains(local.agent_secrets, "AGENT_HEADERS")
    error_message = "The API has no way to call its agent."
  }
}
