import type { Round, Surface, TournamentCategory } from "./tournament.entity";

/** A line of the official ranking of a week. */
export interface RankingSnapshot {
    date: string;
    playerId: number;
    rank: number;
    points: number | null;
}

/** Points won in one tournament: over a period, in all its editions. */
export interface PointsSplit {
    tournament: string;
    category: TournamentCategory;
    surface: Surface | null;
    points: number;
}

export interface RankedPlayer {
    id: number;
    firstName: string;
    lastName: string;
    country: string | null;
}

export interface RankingRow {
    rank: number;
    player: RankedPlayer;
    /** Those of the filters, when there are some. */
    points: number;
    /** In the last official ranking. Null for a period, or below the 150th. */
    officialRank: number | null;
    officialPoints: number | null;
    splits: PointsSplit[];
    tournaments: number;
    /** Tournaments whose points no source gives: `points` lacks them. */
    unknown: number;
}

export interface Ranking {
    /** Null for a period. */
    live: {
        /** The last official ranking. */
        officialDate: string;
        /** The Monday it becomes official, with what is being played. */
        date: string;
    } | null;
    /** Players there are, beyond the rows given. */
    total: number;
    rows: RankingRow[];
}

/** A line of what makes a player's points. */
export interface PlayerResult {
    tournamentId: number;
    name: string;
    label: string | null;
    category: TournamentCategory;
    surface: Surface | null;
    startsOn: string;
    reached: Round;
    /** Null: unknown. */
    points: number | null;
    /** False: not one of the best results, that make the ranking. */
    isCounted: boolean;
    /** The Monday its points leave the ranking. Null for a period. */
    dropsOn: string | null;
}

export interface PlayerRanking {
    player: RankedPlayer;
    /** Best first. */
    results: PlayerResult[];
    /** What the counted results add up to. */
    total: number;
    /** What the ranking says. Null for a period, or below the 150th. */
    livePoints: number | null;
}
