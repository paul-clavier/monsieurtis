import { z } from "zod";
import { SURFACES, TOURNAMENT_CATEGORIES } from "../domain/tournament.entity";
import { listOf } from "./list";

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
