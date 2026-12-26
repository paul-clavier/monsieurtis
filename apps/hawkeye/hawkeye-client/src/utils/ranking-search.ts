import { z } from "zod";
import { SURFACE_IDS, TYPE_IDS } from "./kinds";

/** What the page shows, kept in its address. Nothing: the live ranking. */
export const RankingSearch = z.object({
    types: z.array(z.enum(TYPE_IDS)).optional().catch(undefined),
    surfaces: z.array(z.enum(SURFACE_IDS)).optional().catch(undefined),
    from: z.iso.date().optional().catch(undefined),
    to: z.iso.date().optional().catch(undefined),
    /** Part of a name. */
    player: z.string().optional().catch(undefined),
    by: z.enum(["type", "surface"]).optional().catch(undefined),
    limit: z.number().int().max(500).optional().catch(undefined),
});
export type RankingSearch = z.infer<typeof RankingSearch>;

export const FIRST_SEASON = 2000;

export const seasonDates = (season: number) => ({
    from: `${season}-01-01`,
    to: `${season}-12-31`,
});

/** The season a period covers exactly. */
export function seasonOf({ from, to }: RankingSearch): number | null {
    const season = Number(from?.slice(0, 4));
    const dates = seasonDates(season);
    return from === dates.from && to === dates.to ? season : null;
}
