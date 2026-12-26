# Kuma's page

[kuma.monsieurtis.com](https://kuma.monsieurtis.com), where Kuma is downloaded. The page is
open to all; its buttons and `public/install.sh` ask for a MonsieurTis account, through the
gateway (see "Release it" in `../README.md`). Deployed with the gateway, by `../infra`.

```bash
bun run dev   # http://localhost:3003
```

To try the installer without replacing your own Kuma:

```bash
KUMA_APPLICATIONS=/tmp/apps KUMA_NO_OPEN=1 bash public/install.sh
```

`KUMA_SITE` and `KUMA_ISSUER_URL` point it to other servers.
