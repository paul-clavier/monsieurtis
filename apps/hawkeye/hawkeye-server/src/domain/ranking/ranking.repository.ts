import type { RankingSnapshot } from "@monsieurtis/hawkeye-interfaces/domain/ranking.entity";
import type { RankingResult } from "./ranking.calculator";

export interface PlayerResults {
    playerId: number;
    playerName: string;
    officialRank: number;
    officialPoints: number;
    results: RankingResult[];
    /** Mandatory events of the period, played or not. */
    missed: number;
}

export interface RankingRepository {
    saveMany: (snapshots: RankingSnapshot[]) => Promise<void>;
    /** The last ranking of each season. */
    findYearEndDates: () => Promise<string[]>;
    /** The best players of a ranking, with their results of the last year. */
    findResults: (date: string, top: number) => Promise<PlayerResults[]>;
}
