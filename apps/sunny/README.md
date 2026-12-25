# Sunny

The landing page of [monsieurtis.com](https://monsieurtis.com): a sea, a straw hat, and a
wanted poster for each app. Named after the Thousand Sunny.

- `index.html` is the whole page. To add an app, copy a poster and draw its picture.
- `src/sea.ts` draws the sea and the sky (WebGL, no video). It holds still for people who
  ask for less motion, and the page has a gradient without it.

```bash
bun run dev   # http://localhost:3002
```

`chart/` deploys it on a push to `app_sunny_main`, once `infra/cloud` has the `sunny`
namespace and the domain's own DNS record (`"@"` in `subdomains`).
