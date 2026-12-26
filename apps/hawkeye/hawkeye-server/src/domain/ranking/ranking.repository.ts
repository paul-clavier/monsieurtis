import type {
    PlayerResult,
    PointsSplit,
    RankedPlayer,
    RankingSnapshot,
} from "@monsieurtis/hawkeye-interfaces/domain/ranking.entity";
import type {
    Surface,
    TournamentCategory,
} from "@monsieurtis/hawkeye-interfaces/domain/tournament.entity";
import type {
    Career,
    MandatoryEvent,
    RankingResult,
} from "./ranking.calculator";

export interface PlayerResults {
    player: RankedPlayer;
    officialRank: number;
    officialPoints: number;
    career: Career;
    results: RankingResult[];
    mandatoryEvents: MandatoryEvent[];
}

/** Empty lists: no filter. */
export interface TournamentFilter {
    categories: TournamentCategory[];
    surfaces: Surface[];
}

export type PeriodFilter = TournamentFilter & { from: string; to: string };

export interface PeriodPoints {
    rank: number;
    player: RankedPlayer;
    points: number;
    tournaments: number;
    unknown: number;
    splits: PointsSplit[];
}

export interface RankingRepository {
    saveMany: (snapshots: RankingSnapshot[]) => Promise<void>;
    /** The last ranking of each season. */
    findYearEndDates: () => Promise<string[]>;
    findLastDate: () => Promise<string | null>;
    /**
     * The best players of a ranking, with their results of the year before it,
     * and after it up to `until`.
     */
    findResults: (
        date: string,
        top: number,
        until?: string,
    ) => Promise<PlayerResults[]>;
    /** Who won points in tournaments that ended in a period, best first. */
    findPeriod: (
        filter: PeriodFilter,
        search: string,
        limit: number,
    ) => Promise<{ total: number; rows: PeriodPoints[] }>;
    findPlayerPeriod: (
        playerId: number,
        filter: PeriodFilter,
    ) => Promise<PlayerResult[]>;
}
