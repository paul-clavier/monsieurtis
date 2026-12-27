# Switch on the agent

What only a console can do. Until it is done, the rest of Hawkeye works, and the page of the
agent says that it isn't switched on.

## 1. The keys

- [ ] **Modal, a token to deploy.** [Settings → API tokens](https://modal.com/settings/tokens): a
      new one, for GitHub only. It can do anything on the account, so the app never gets it.
- [ ] **Modal, a proxy token.** [Settings → Proxy auth tokens](https://modal.com/settings/proxy-auth-tokens):
      a new one. It opens the agent, and nothing else. This is the one that the API holds.
- [ ] **Gemini.** [Google AI Studio](https://aistudio.google.com/apikey): a key for Hawkeye, not
      the one of Kuma, so that one can't use up the other.

In 1Password, one item each, in `password`:

| Item                                | Value                          |
| ----------------------------------- | ------------------------------ |
| `modal.MODAL_HAWKEYE_DEPLOY_KEY`    | `ak-…`, of the token to deploy |
| `modal.MODAL_HAWKEYE_DEPLOY_SECRET` | `as-…`                         |
| `modal.MODAL_HAWKEYE_PROXY_KEY`     | `wk-…`, of the proxy token     |
| `modal.MODAL_HAWKEYE_PROXY_TOKEN`   | `ws-…`                         |
| `google.GOOGLE_HAWKEYE_AI_STUDIO`   | the key of AI Studio           |

```bash
make sync-secrets
```

## 2. The limits

- [ ] Modal, [Settings → Usage](https://modal.com/settings/usage): a monthly budget. The agent
      runs in two containers at most, but this is what stops the bill.
- [ ] Google: leave the project **without billing** and it is free, and stops at the quota of the
      day. Google may then read the questions, as the page says. With billing, set a budget.

## 3. Deploy

`infra_cloud_main` first: it makes the address `hawkeye-READER_DATABASE_URL`, that the
migration and the API need. Then `app_hawkeye_main`, or run `hawkeye-cd` again if only the keys
are new.

- [ ] `https://hawkeye.monsieurtis.com/api/agent` says `{"isAvailable":true}`
- [ ] if it says `false`, the warnings of `hawkeye-cd` tell why. `invalid credentials` is the
      proxy token: `KEY` and `TOKEN` must come from the same one, made in the workspace where
      the agent is
- [ ] the agent answers a question, and shows its queries
- [ ] "delete every player" gets a refusal

## Change a key

- **Gemini, or the token to deploy**: 1Password, `make sync-secrets`, run `hawkeye-cd` again.
- **The proxy token**: the same, and add 1 to `agent_proxy_version` in `variables.tf`.
- **The password of `hawkeye_reader`**: add 1 to `credentials_version` of Hawkeye in
  `infra/cloud/variables.tf`, deploy it, then deploy Hawkeye: its migration gives it to the role.
