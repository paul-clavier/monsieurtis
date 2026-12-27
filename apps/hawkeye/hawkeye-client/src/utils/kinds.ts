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

export const SURFACES = {
    CLAY: { label: "Clay", color: "var(--series-2)" },
    HARD: { label: "Hard", color: "var(--series-1)" },
    GRASS: { label: "Grass", color: "var(--series-6)" },
} as const satisfies Partial<Record<Surface, Kind>>;
export type SurfaceId = keyof typeof SURFACES;
export const SURFACE_IDS = Object.keys(SURFACES) as SurfaceId[];

/** Carpet, that nobody plays on any more, and the unknown ones. */
const OTHER_SURFACE: Kind = { label: "Other", color: "var(--event-others)" };
const isShown = (surface: Surface | null): surface is SurfaceId =>
    !!surface && surface in SURFACES;
export const surfaceLabel = (surface: Surface | null): string =>
    (isShown(surface) ? SURFACES[surface] : OTHER_SURFACE).label;

export const categoriesOf = (types: TypeId[]): TournamentCategory[] =>
    types.flatMap((type) => TYPES[type].categories);

export const typeOf = (category: TournamentCategory): TypeId =>
    TYPE_IDS.find((type) =>
        (TYPES[type].categories as readonly string[]).includes(category),
    )!;

/** The big events, in the order of the season, as are their colours. */
const EVENTS = [
    "Australian Open",
    "Indian Wells",
    "Miami",
    "Monte Carlo",
    "Madrid",
    "Rome",
    "Roland Garros",
    "Wimbledon",
    "Canada",
    "Cincinnati",
    "US Open",
    "Shanghai",
    "Paris",
    "ATP Finals",
];
const BIG_CATEGORIES: TournamentCategory[] = [
    "GRAND_SLAM",
    "MASTERS_1000",
    "ATP_FINALS",
];
const OTHERS = "Others";

/** Those of `EVENTS`, and one colour for all the others. */
const TOURNAMENTS: Record<string, Kind> = {
    ...Object.fromEntries(
        EVENTS.map((label, i) => [
            label,
            { label, color: `var(--event-${i + 1})` },
        ]),
    ),
    [OTHERS]: { label: OTHERS, color: "var(--event-others)" },
};

type Event = Pick<PointsSplit, "tournament" | "category">;
/** By the category too: there is a Challenger in Madrid. */
const eventOf = ({ tournament, category }: Event): string =>
    BIG_CATEGORIES.includes(category) && EVENTS.includes(tournament)
        ? tournament
        : OTHERS;
export const eventColor = (event: Event): string =>
    TOURNAMENTS[eventOf(event)]!.color;

export const SPLITS = ["type", "surface", "tournament"] as const;
export type SplitBy = (typeof SPLITS)[number];

const KINDS: Record<
    SplitBy,
    { kinds: [string, Kind][]; kindOf: (split: PointsSplit) => string }
> = {
    type: {
        kinds: TYPE_IDS.map((id) => [id, TYPES[id]]),
        kindOf: ({ category }) => typeOf(category),
    },
    surface: {
        kinds: [...Object.entries(SURFACES), ["OTHER", OTHER_SURFACE]],
        kindOf: ({ surface }) => (isShown(surface) ? surface : "OTHER"),
    },
    tournament: { kinds: Object.entries(TOURNAMENTS), kindOf: eventOf },
};

export interface Part extends Kind {
    id: string;
    points: number;
}

/** The points of a player, one part for each kind they won some in. */
export function partsOf(splits: PointsSplit[], by: SplitBy): Part[] {
    const { kinds, kindOf } = KINDS[by];
    return kinds.flatMap(([id, { label, color }]) => {
        const points = splits
            .filter((split) => kindOf(split) === id)
            .reduce((sum, split) => sum + split.points, 0);
        return points > 0 ? [{ id, label, color, points }] : [];
    });
}

/** The kinds there are in some bars, in their order. */
export const legendOf = (
    bars: Part[][],
    by: SplitBy,
): (Kind & { id: string })[] => {
    const ids = new Set(bars.flat().map(({ id }) => id));
    return KINDS[by].kinds.flatMap(([id, { label, color }]) =>
        ids.has(id) ? [{ id, label, color }] : [],
    );
};
