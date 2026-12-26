# Sunny

The landing page of [monsieurtis.com](https://monsieurtis.com): a sea chart inked like
an early cartoon, a straw hat, and an island for each app. Named after the Thousand Sunny, which sails between them.

- `index.html` is the page: the title, the links, and the boxes where the islands go.
- `src/chart.ts` draws the chart around them (canvas, redrawn on resize): the sea, the
  mainland, the compass. `src/terrain.ts` is what stands on the land, `src/ink.ts` the pen.
- `src/voyage.ts` plots the route and moves the ship, which holds still for people who ask
  for less motion.
- `docs.html` is the Docs tab, and `public/install.sh` installs the `tis` CLI (`apps/tis/cli`).

To add an app, add a `.place` link in `index.html`, its position in `src/styles.css`, and
its shores and landmark in `ISLANDS` (`src/chart.ts`). The route goes from one `data-port` to
the next, and leaves from `data-depart` if the island has one.

```bash
bun run dev   # http://localhost:3002
```

`infra/` deploys it when `main` is merged into `app_sunny_main`.
