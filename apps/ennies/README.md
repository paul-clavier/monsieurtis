# Ennies

Shows what the law would say if a bill, or an amendment, were passed. An amendment
reads "in paragraph 4, replace the words…": Ennies applies it to the bill, applies
the bill to the articles in force, and shows the result, to read or as a diff.

## Thanks

The idea to read a law as one follows a code repository comes from
[LoiHub](https://github.com/tissad-101010/LoiHub), made at the 2026 hackathon of the
Assemblée nationale. LoiHub has no license, so none of its code is here: Ennies is
written from scratch, and credits LoiHub in its footer and on its "À propos" page.

## Run it

```bash
bun run dev        # http://localhost:3004
bun run test
bun run ingest     # rebuilds public/data from the open data
bun run coverage   # how much of the real texts the engine applies (-v: what it misses)
```

There is no server: the pages read `public/data`, and the engine runs in the browser.

## How it works

`src/domain` holds the engine, without any AI: the language of the texts is regular enough.

1. `instructions.ts` splits a text in instructions, with their nesting and quotes.
2. `edit.ts` finds the place that one means, and changes it.
3. `amend-bill.ts` applies amendments to a bill, `amend-law.ts` a bill to the law.
4. `comparison.ts` and `diff.ts` compare any two of these, and give git's lines.

**It never guesses in silence.** An instruction is applied, applied with a doubt that
is shown, or not applied and listed with the reason.

## Interface

The components are those of `@monsieurtis/ui`, with the colors of `src/styles.css`. The state
of a page is in its address, so that a comparison can be shared.

## Data

| What                 | Where from                                                                              |
| -------------------- | --------------------------------------------------------------------------------------- |
| Bills and amendments | [data.assemblee-nationale.fr](https://data.assemblee-nationale.fr)                      |
| Path, votes, people  | The same site; the photos are read from assemblee-nationale.fr                          |
| Articles in force    | LEGI (DILA), in [the State's edition](https://huggingface.co/datasets/AgentPublic/legi) |

The Assemblée's server limits the reads of its amendments archive (429): the script
reads each bill's amendments in one request, and waits when it is asked to.

## Online

`infra/` deploys it to [ennies.monsieurtis.com](https://ennies.monsieurtis.com) when `main` is
merged into `app_ennies_main`. The data is a part of the site: run `ingest`, then deploy.

## Not done yet

- The bills are a list in `scripts/ingest.ts`, one code each. Laws outside of a code are not loaded.
- The Sénat's amendments, and its committee's texts. What it votes is there, as the Assemblée prints it again.
- Older texts of a corrected amendment: the open data only has the last one.
- Sub-amendments, which change an amendment and not the bill.
