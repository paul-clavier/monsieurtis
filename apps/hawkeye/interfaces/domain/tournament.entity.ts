export const TOURNAMENT_CATEGORIES = [
    "GRAND_SLAM",
    "MASTERS_1000",
    "ATP_500",
    "ATP_250",
    "ATP_FINALS",
    "NEXT_GEN_FINALS",
    "TEAM_EVENT",
    "DAVIS_CUP",
    "OLYMPICS",
    "CHALLENGER",
    "ITF",
] as const;
export type TournamentCategory = (typeof TOURNAMENT_CATEGORIES)[number];

export const SURFACES = ["HARD", "CLAY", "GRASS", "CARPET"] as const;
export type Surface = (typeof SURFACES)[number];

/** In the order a player goes through them. `W` is for who won the final. */
export const ROUNDS = [
    "Q1",
    "Q2",
    "Q3",
    "Q4",
    "R128",
    "R64",
    "R32",
    "RR",
    "R16",
    "QF",
    "SF",
    "BR",
    "F",
    "W",
] as const;
export type Round = (typeof ROUNDS)[number];

/** One edition. Editions of the same event only share their `name`. */
export interface Tournament {
    id: number;
    sourceId: string;
    seasonYear: number;
    name: string;
    /** Tells apart two events with one name in a season. */
    label: string | null;
    sponsorName: string | null;
    city: string | null;
    category: TournamentCategory;
    /** Which row of the points table applies, when the category doesn't say. */
    pointsClass: string | null;
    surface: Surface | null;
    drawSize: number | null;
    startsOn: string;
    isNameReviewed: boolean;
}

export interface Stage {
    tournamentId: number;
    round: Round;
    /** For a player who stops there. `null`: unknown. */
    points: number | null;
}

/** A player in a tournament. */
export interface Entry {
    tournamentId: number;
    playerId: number;
    seed: number | null;
    entryType: string | null;
    reached: Round;
    /** `null`: unknown, never 0. */
    points: number | null;
}
