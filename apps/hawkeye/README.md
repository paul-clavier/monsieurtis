# Hawkeye

ATP tennis since 2000: rankings, matches, points and records. Private, and not commercial (see [Sources](#sources)).

| Page                    | What it shows                                                                                                                                                                           |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rankings                | the live ranking, or the points won between two dates; where the points of each player come from, by type of tournament, surface or tournament; under a row, the tournaments one by one |
| Explore, Records, Agent | not built yet                                                                                                                                                                           |

- **The site** (`hawkeye-client`) only talks to **the API** (`hawkeye-server`), and the API reads the database in read-only transactions.
- **Only the owner gets in**: `owner_only` in `infra/identity/variables.tf`. The API checks the token of each call.
- **The live ranking** is the last official one, plus what was played since, minus what is a year old. It stops at 150 players: the source of the weekly ranking gives no more.
- **The points of a period** are all those won in it, not only the best results that a ranking counts. Those before 2009 are doubled when the period goes past it, as the ATP did.

## The data

| Table                        | One row is                                                            |
| ---------------------------- | --------------------------------------------------------------------- |
| `season`, `player`           | a year, a player                                                      |
| `tournament`                 | an edition. Editions of an event only share their `name`              |
| `stage`                      | a round of a tournament, and the points for who stops there           |
| `entry`                      | a player in a tournament: seed, last round, ranking points won        |
| `match`, `match_stats`       | a match, and the serve statistics of each player                      |
| `match_set`, `game`, `point` | what a match is made of. Games and points only exist for some matches |
| `ranking_snapshot`           | a player in the official ranking of a week                            |
| `tournament_alias`           | the name of an event, from that of a source                           |
| `tournament_fact`            | the category, city and sponsor of an edition                          |
| `import_run`, `import_issue` | a step of the pipeline, and what it could not place                   |

- **Unknown is null, never 0.** Points of an entry are null when no table gives them.
- **"Winner" and "loser" are those of the match** in sets, games and points.
- `match.has_all_points` says that the points add up to the score. Only count a streak of points on these matches.
- A new city makes a new name, and a new sponsor doesn't.

## The pipeline

```bash
docker compose -f apps/hawkeye/hawkeye-server/compose.yml up -d --wait
cd apps/hawkeye/hawkeye-server
cp .env.example .env
bun run prisma:migrate
bun run pipeline
```

Then the API and the site, that signs in against production:

```bash
PORT=8010 bun run start:dev
cd ../hawkeye-client && bun run dev # http://localhost:3010
```

| Step       | What it does                                                                     |
| ---------- | -------------------------------------------------------------------------------- |
| `fetch`    | keeps a copy of each file of the sources (`.data`, or a bucket with `S3_BUCKET`) |
| `players`  | loads the players                                                                |
| `rankings` | loads the official ranking of each week                                          |
| `matches`  | loads tournaments, entries and matches, and works out the ranking points         |
| `points`   | loads games and points                                                           |
| `check`    | works out the ranking of the top 50 each December, against the official one      |

`--steps matches,points --from 2025` runs a part of it. Running a step twice changes nothing.

### After June 2026

The archive stopped there. Other sources go on, and only fill what it lacks:

| What                                                   | From         |
| ------------------------------------------------------ | ------------ |
| Main draws of the ATP Tour and Challengers, with stats | TennisMyLife |
| Class (50 to 175) and winner of each Challenger        | Wikipedia    |
| Qualifying of the ATP Tour, scores only                | ESPN         |
| The first 150 of each weekly ranking                   | ESPN         |

They have their own ids for players, so `player-directory.ts` finds ours by name and birth date. A player found nowhere is added, with an id above 10,000,000, and is in `import_issue` as `new-player`.

What a step could not place is in `import_issue`. It is never guessed.

### Online

The site, the API and three Cloud Run jobs, in [`infra`](infra). A merge into `app_hawkeye_main` deploys them.

| Job                      | When                                             | What it does                                 |
| ------------------------ | ------------------------------------------------ | -------------------------------------------- |
| `hawkeye-server-migrate` | each deploy                                      | applies the migrations                       |
| `hawkeye-refresh`        | every day, 05:00 UTC                             | rankings and matches of the last two seasons |
| `hawkeye-import`         | each deploy, and the 1st of the month, 04:00 UTC | every step, since 2000                       |

- **Only what changed is written.** Neon gives 1 GB, and a row written again takes its space twice until a vacuum. `checksum` tells whether a tournament, or the points of a match, are the same as before.
- **The database is dumped on Mondays**, not every night: Neon stops a project past 5 GB read in a month.
- To run one now: `gcloud run jobs execute hawkeye-import --region europe-west1 --project monsieurtis-498621 --wait`

### Nothing to keep up by hand

The sources give the category of a new tournament. `tournament_alias` and `tournament_fact` hold what they don't say about the past, and a migration fills them. An event they don't know keeps the name of its source, with `is_name_reviewed` at false. The points of each round are in `src/domain/ranking/points.rules.ts`: they change when the ATP changes its rules.

### What is missing

- After June 2026: ITF events, the qualifying of Challengers, and rankings below 150. So points of players outside the top 100 are too low.
- Points of ITF events before 2019, of team events before 2020, of the ATP Cup 2021, the United Cup 2023 and the Davis Cup from 2009 to 2015.
- Points of matches at the Australian Open and Roland Garros after 2021, except those charted by hand.
- What a player lost to a sanction: Jannik Sinner still has his 400 points of Indian Wells 2024.
- The ranking is not worked out between March 2020 and August 2022, when Covid changed its rules.

## Sources

- [Jeff Sackmann / Tennis Abstract](https://github.com/JeffSackmann), CC BY-NC-SA 4.0: matches, rankings, players, points of the Slams, through [an archive](https://huggingface.co/datasets/Aneeshers/tennis-sackmann-archive).
- [Match Charting Project](https://github.com/JeffSackmann/tennis_MatchChartingProject), CC BY-NC-SA 4.0: matches charted shot by shot by volunteers.
- [TennisMyLife](https://stats.tennismylife.org): matches since June 2026. For education and research, no commercial use.
- ESPN, through the addresses its own site uses: they are not documented, and may change without notice.
- [Wikipedia](https://en.wikipedia.org/wiki/2025_ATP_Tour), CC BY-SA 4.0: categories, cities and sponsors of tournaments, and the points tables.

The first three forbid any commercial use.
