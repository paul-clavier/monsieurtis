import { z } from "zod";
import { SURFACES, TOURNAMENT_CATEGORIES } from "../domain/tournament.entity";

/** "CLAY,GRASS". Nothing: no filter. */
const listOf = <const Values extends readonly [string, ...string[]]>(
    values: Values,
) =>
    z
        .string()
        .optional()
        .transform((text) => text?.split(",").filter(Boolean) ?? [])
        .pipe(z.array(z.enum(values)));

/** Query of `GET /rankings`. Without dates: the live ranking. */
export const RankingFilters = z
    .object({
        categories: listOf(TOURNAMENT_CATEGORIES),
        surfaces: listOf(SURFACES),
        from: z.iso.date().optional(),
        to: z.iso.date().optional(),
        search: z.string().trim().max(60).default(""),
        limit: z.coerce.number().int().min(1).max(500).default(100),
    })
    .refine(({ from, to }) => !from === !to && (!from || from <= to!), {
        message: "Give both dates, the first one first",
        path: ["from"],
    });

export type RankingFiltersDTO = z.infer<typeof RankingFilters>;
