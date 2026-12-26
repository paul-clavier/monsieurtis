# Kuma's page

[kuma.monsieurtis.com](https://kuma.monsieurtis.com), where Kuma is downloaded. The links and
`public/install.sh` take the latest GitHub release. Deployed with the gateway, by `../chart`.

```bash
bun run dev   # http://localhost:3003
```

To try the installer on a build of this computer:

```bash
KUMA_RELEASE=file://$PWD/../release KUMA_APPLICATIONS=/tmp/apps bash public/install.sh
```
