import type { PointsSplit } from "@monsieurtis/hawkeye-interfaces/domain/ranking.entity";
import type {
    Surface,
    TournamentCategory,
} from "@monsieurtis/hawkeye-interfaces/domain/tournament.entity";

interface Kind {
    label: string;
    /** A CSS colour. It never changes with the filters. */
    color: string;
}

/** In the order of the bars: neighbours were checked for colour blindness. */
export const TYPES = {
    slam: {
        label: "Grand Slam",
        color: "var(--series-1)",
        categories: ["GRAND_SLAM"],
    },
    masters: {
        label: "Masters 1000",
        color: "var(--series-2)",
        categories: ["MASTERS_1000"],
    },
    "500": {
        label: "ATP 500",
        color: "var(--series-3)",
        categories: ["ATP_500"],
    },
    "250": {
        label: "ATP 250",
        color: "var(--series-4)",
        categories: ["ATP_250"],
    },
    finals: {
        label: "ATP Finals",
        color: "var(--series-5)",
        categories: ["ATP_FINALS"],
    },
    team: {
        label: "Team, Olympics",
        color: "var(--series-6)",
        categories: ["TEAM_EVENT", "DAVIS_CUP", "OLYMPICS", "NEXT_GEN_FINALS"],
    },
    challenger: {
        label: "Challenger",
        color: "var(--series-7)",
        categories: ["CHALLENGER"],
    },
    itf: { label: "ITF", color: "var(--series-8)", categories: ["ITF"] },
} as const satisfies Record<
    string,
    Kind & { categories: TournamentCategory[] }
>;
export type TypeId = keyof typeof TYPES;
/** Numbers come first in an object: the order is said here. */
export const TYPE_IDS: TypeId[] = [
    "slam",
    "masters",
    "500",
    "250",
    "finals",
    "team",
    "challenger",
    "itf",
];

export const SURFACES: Record<Surface, Kind> = {
    CLAY: { label: "Clay", color: "var(--series-2)" },
    HARD: { label: "Hard", color: "var(--series-1)" },
    GRASS: { label: "Grass", color: "var(--series-6)" },
    CARPET: { label: "Carpet", color: "var(--series-7)" },
};
export const SURFACE_IDS = Object.keys(SURFACES) as Surface[];

export const categoriesOf = (types: TypeId[]): TournamentCategory[] =>
    types.flatMap((type) => TYPES[type].categories);

export const typeOf = (category: TournamentCategory): TypeId =>
    TYPE_IDS.find((type) =>
        (TYPES[type].categories as readonly string[]).includes(category),
    )!;

export type SplitBy = "type" | "surface";

export interface Part extends Kind {
    id: string;
    points: number;
}

/** The points of a player, one part for each kind they won some in. */
export function partsOf(splits: PointsSplit[], by: SplitBy): Part[] {
    const kinds: [string, Kind][] =
        by === "type"
            ? TYPE_IDS.map((id) => [id, TYPES[id]])
            : SURFACE_IDS.map((id) => [id, SURFACES[id]]);
    return kinds.flatMap(([id, { label, color }]) => {
        const points = splits
            .filter(({ category, surface }) =>
                by === "type" ? typeOf(category) === id : surface === id,
            )
            .reduce((sum, split) => sum + split.points, 0);
        return points > 0 ? [{ id, label, color, points }] : [];
    });
}
