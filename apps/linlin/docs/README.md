# Docs of the Linlin API

[docs-linlin.monsieurtis.com](https://docs-linlin.monsieurtis.com), hosted by Fern. The reference
comes from `apps/linlin/interfaces/openapi.json`; the other pages are in `fern/pages`.
`linlin-cd` publishes them after each deploy.

```bash
cd apps/linlin/docs
bunx fern-api@5.258.0 check
bunx fern-api@5.258.0 docs dev
```

## Once

1. Make an account on [Fern's dashboard](https://dashboard.buildwithfern.com), with an
   organization named `monsieurtis`. If the name is taken, change it here in
   `fern/fern.config.json` and in `apps/tis/cli/fern/fern.config.json`.
2. Create a token there. Put it in the 1Password vault as `fern.FERN_API_KEY`, then
   `make sync-secrets`.
3. On the docs site in the dashboard, open **Domains**. Put the TXT value for the ownership in
   `docs_domain` (`apps/linlin/infra/variables.tf`), deploy, then click **Verify ownership**. If
   it then asks for one for the certificate, do the same with it.
