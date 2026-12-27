import type { MatchEnding, MatchSet } from "./match.entity";
import type { RankedPlayer } from "./ranking.entity";
import type { Round, Surface, TournamentCategory } from "./tournament.entity";

/** Countries play these: the sources don't say which one won. */
export const TEAM_CATEGORIES: TournamentCategory[] = [
    "TEAM_EVENT",
    "DAVIS_CUP",
];

/** What people call the tour: those that search engines are told about. */
export const TOUR_CATEGORIES: TournamentCategory[] = [
    "GRAND_SLAM",
    "MASTERS_1000",
    "ATP_500",
    "ATP_250",
    "ATP_FINALS",
    "NEXT_GEN_FINALS",
    "OLYMPICS",
    "TEAM_EVENT",
];

export interface PalmaresTournament {
    id: number;
    season: number;
    /** Its place in an address: only one has it in a season. */
    slug: string;
    name: string;
    label: string | null;
    sponsorName: string | null;
    city: string | null;
    category: TournamentCategory;
    surface: Surface | null;
    drawSize: number | null;
    startsOn: string;
}

export interface Finalist extends RankedPlayer {
    seed: number | null;
    /** Ranking points of the whole tournament. `null`: unknown, never 0. */
    points: number | null;
}

export interface Final {
    winner: Finalist;
    loser: Finalist;
    score: string | null;
    ending: MatchEnding;
}

export type PalmaresTournamentWithFinal = PalmaresTournament & {
    /** Null: not played yet, or won by a team. */
    final: Final | null;
};

export interface DrawPlayer extends Finalist {
    /** Q, WC, LL… null for a direct entry. */
    entryType: string | null;
}

export interface DrawMatch {
    id: number;
    round: Round;
    /** Most sources number them from the top of the draw to its bottom. */
    no: number | null;
    winnerId: number;
    loserId: number;
    score: string | null;
    ending: MatchEnding;
    minutes: number | null;
    sets: Omit<MatchSet, "no">[];
}

export type PalmaresTournamentWithDraw = PalmaresTournamentWithFinal & {
    /** Points of who stops at each round. */
    stages: { round: Round; points: number | null }[];
    players: DrawPlayer[];
    matches: DrawMatch[];
    /** Every edition of the event, this one too, last first. */
    editions: PalmaresTournamentWithFinal[];
};
