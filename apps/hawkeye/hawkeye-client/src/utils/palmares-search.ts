import { TOUR_CATEGORIES } from "@monsieurtis/hawkeye-interfaces/domain/palmares.entity";
import type { TournamentCategory } from "@monsieurtis/hawkeye-interfaces/domain/tournament.entity";
import { z } from "zod";
import { SURFACE_IDS, TYPES } from "./kinds";

/** As the types of the rankings, with the Davis Cup apart: 80 ties a season. */
export const LEVELS = {
    slam: TYPES.slam,
    masters: TYPES.masters,
    "500": TYPES["500"],
    "250": TYPES["250"],
    finals: TYPES.finals,
    team: {
        ...TYPES.team,
        categories: ["TEAM_EVENT", "OLYMPICS", "NEXT_GEN_FINALS"],
    },
    davis: { ...TYPES.team, label: "Davis Cup", categories: ["DAVIS_CUP"] },
    challenger: TYPES.challenger,
    itf: TYPES.itf,
} as const satisfies Record<
    string,
    { label: string; color: string; categories: readonly TournamentCategory[] }
>;
export type LevelId = keyof typeof LEVELS;
export const LEVEL_IDS: LevelId[] = [
    "slam",
    "masters",
    "500",
    "250",
    "finals",
    "team",
    "davis",
    "challenger",
    "itf",
];

/** What the page shows, kept in its address. */
export const PalmaresSearch = z.object({
    /** None: the ATP Tour. */
    levels: z.array(z.enum(LEVEL_IDS)).optional().catch(undefined),
    surfaces: z.array(z.enum(SURFACE_IDS)).optional().catch(undefined),
    /** The slug of the tournament whose draw is open. */
    open: z.string().optional().catch(undefined),
});
export type PalmaresSearch = z.infer<typeof PalmaresSearch>;

export const categoriesOfLevels = (
    levels: LevelId[] = [],
): TournamentCategory[] =>
    levels.length === 0
        ? TOUR_CATEGORIES
        : levels.flatMap((level) => [...LEVELS[level].categories]);
