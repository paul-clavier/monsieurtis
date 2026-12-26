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
bun run ingest     # every bill, in public/data: 10 minutes the first time, then 1
bun run dev        # http://localhost:3004
bun run test
bun run coverage   # how well the engine reads them (-v: what it misses)
```

There is no server: the pages read `public/data`, and the engine runs in the browser.
`public/data` (370 MB) and `.cache` (what was downloaded) are not in git.
`bun run ingest N54445` builds one bill only, by the end of its number.

## How it works

`src/domain` holds the engine, without any AI: the language of the texts is regular enough.

1. `instructions.ts` splits a text in instructions, with their nesting and quotes.
2. `references.ts` knows the codes, and the names of the laws outside of them.
3. `edit.ts` finds the place that an instruction means, and changes it.
4. `amend-bill.ts` applies amendments to a bill, `amend-law.ts` a bill to the law.
5. `comparison.ts` and `diff.ts` compare any two of these, and give git's lines.

**It must not guess in silence.** An instruction is applied, applied with a doubt that is
shown, or not applied and listed with the reason. A wrong text without a warning is the worst
that it can do: `coverage` counts these first, against the law as it was published once the
bill was promulgated. Another law can also be why they differ.

| December 2026                                     |      |
| ------------------------------------------------- | ---- |
| Instructions applied                              | 75 % |
| Articles the same as the law published afterwards | 70 % |
| Articles that differ, and the page says so        | 17 % |
| Articles that differ, and it doesn't              | 13 % |

## Interface

The components are those of `@monsieurtis/ui`, with the colors of `src/styles.css`. The state
of a page is in its address, so that a comparison can be shared.

## Data

| What                 | Where from                                                                              |
| -------------------- | --------------------------------------------------------------------------------------- |
| Bills and amendments | [data.assemblee-nationale.fr](https://data.assemblee-nationale.fr)                      |
| Path, votes, people  | The same site; the photos are read from assemblee-nationale.fr                          |
| Articles in force    | LEGI (DILA), in [the State's edition](https://huggingface.co/datasets/AgentPublic/legi) |

Every bill of the current term, since July 2024, that the Assemblée has printed. A bill that
was promulgated is compared to the law of the day before.

## Online

`infra/` deploys it to [ennies.monsieurtis.com](https://ennies.monsieurtis.com) when `main` is
merged into `app_ennies_main`. The workflow builds the data, so the site is as fresh as its
last deploy: it also runs each night.

## Not done yet

- Tables, titles of sections, and whole sections that are repealed.
- The Sénat's amendments, votes and committee texts, and the bills that never came to the
  Assemblée. What the Sénat votes is there, as the Assemblée prints it again.
- The terms before 2024: the same files exist.
- Older texts of a corrected amendment: the open data only has the last one.
- Sub-amendments, which change an amendment and not the bill.
