import type { Round } from "./tournament.entity";

export type MatchEnding =
    | "COMPLETED"
    | "RETIRED"
    | "WALKOVER"
    | "DEFAULTED"
    | "ABANDONED"
    | "UNKNOWN";

export type PointSource = "MATCH_CHARTING" | "SLAM_POINT_BY_POINT";

export interface Match {
    id: number;
    tournamentId: number;
    round: Round;
    no: number | null;
    winnerId: number;
    loserId: number;
    winnerRank: number | null;
    loserRank: number | null;
    score: string | null;
    ending: MatchEnding;
    bestOf: number | null;
    minutes: number | null;
    /** `null`: this match has no point. */
    pointSource: PointSource | null;
    /** Whether its points add up to its score. */
    hasAllPoints: boolean;
}

export interface MatchStats {
    aces: number | null;
    doubleFaults: number | null;
    servePoints: number | null;
    firstServesIn: number | null;
    firstServesWon: number | null;
    secondServesWon: number | null;
    serviceGames: number | null;
    breakPointsSaved: number | null;
    breakPointsFaced: number | null;
}

/** "Winner" and "loser" are those of the match, here and below. */
export interface MatchSet {
    no: number;
    winnerGames: number;
    loserGames: number;
    tieBreakLoserPoints: number | null;
}

export interface Game {
    setNo: number;
    no: number;
    isTieBreak: boolean;
    servedByWinner: boolean;
    wonByWinner: boolean;
}

export type PointOutcome =
    | "ACE"
    | "UNRETURNED_SERVE"
    | "DOUBLE_FAULT"
    | "WINNER"
    | "FORCED_ERROR"
    | "UNFORCED_ERROR"
    | "UNKNOWN";

export interface Point {
    no: number;
    setNo: number;
    gameNo: number;
    servedByWinner: boolean;
    wonByWinner: boolean;
    outcome: PointOutcome;
    serveNo: 1 | 2 | null;
    serveKmh: number | null;
    /** Shots that landed in, the serve included. */
    rallyLength: number | null;
}
