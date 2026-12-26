.DEFAULT_GOAL := help
.PHONY: help list-secrets sync-secrets tofu-login tofu-lock tofu-test

ROOTS := infra/bootstrap infra/cloud infra/identity infra/monitoring $(wildcard apps/*/infra)

help: ## Show this help
	@awk 'BEGIN {FS = ":.*?## "} /^[a-z-]+:.*?## / { printf "  \033[36m%-14s\033[0m %s\n", $$1, $$2 }' $(MAKEFILE_LIST)

# ─── secrets ──────────────────────────────────────────────────────────────────
list-secrets: ## List 1Password secrets in the MonsieurTis vault
	@op item list --vault "MonsieurTis"

sync-secrets: ## Copy the secrets that the workflows use from 1Password to GitHub
	@./scripts/sync-1password-with-git.sh

# ─── infra ────────────────────────────────────────────────────────────────────
tofu-login: ## Credentials for tofu in this terminal: eval "$(make tofu-login)"
	@./infra/env.sh

tofu-test: ## Format, validate and plan every root, without any account
	@tofu fmt -check -recursive infra
	@for root in $(ROOTS); do echo "── $$root"; \
		(cd $$root && tofu init -backend=false -input=false >/dev/null && tofu validate && tofu test) || exit 1; \
	done

tofu-lock: ## Lock the providers for GitHub's runners and for Macs
	@for root in $(ROOTS); do \
		(cd $$root && tofu providers lock -platform=linux_amd64 -platform=darwin_arm64 -platform=darwin_amd64) || exit 1; \
	done
