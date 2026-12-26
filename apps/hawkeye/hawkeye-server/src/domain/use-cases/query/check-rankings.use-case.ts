import type {
    ImportIssue,
    ImportReport,
} from "@/domain/import-run/import-run.repository";
import { RANKING_REPOSITORY } from "@/domain/injection-tokens";
import {
    computeRanking,
    countMissed,
    countsFrom,
    countsUntil,
    isFrozen,
} from "@/domain/ranking/ranking.calculator";
import type { RankingRepository } from "@/domain/ranking/ranking.repository";
import { Inject, Injectable } from "@nestjs/common";
import type { UseCase } from "../use-case";

export interface RankingAccuracy {
    date: string;
    players: number;
    exact: number;
    /** Not exact, and at most 1% away from the official points. */
    close: number;
    /** Players with a result whose points are unknown. */
    incomplete: number;
    averageGap: number;
}

export interface CheckRankingsPort {
    top: number;
}

/** Compares our points with the official ones, at the end of each season. */
@Injectable()
export class CheckRankingsUseCase implements UseCase<
    CheckRankingsPort,
    ImportReport & { accuracy: RankingAccuracy[] }
> {
    constructor(
        @Inject(RANKING_REPOSITORY)
        private readonly rankings: RankingRepository,
    ) {}

    async execute({ top }: CheckRankingsPort) {
        const issues: ImportIssue[] = [];
        const accuracy: RankingAccuracy[] = [];
        for (const date of await this.rankings.findYearEndDates()) {
            if (isFrozen(date)) continue;
            const players = await this.rankings.findResults(date, top);
            const line: RankingAccuracy = {
                date,
                players: players.length,
                exact: 0,
                close: 0,
                incomplete: 0,
                averageGap: 0,
            };
            for (const player of players) {
                const { total } = computeRanking(
                    player.results,
                    date,
                    countMissed(
                        player.results,
                        player.mandatoryEvents,
                        player.career,
                        date,
                    ),
                );
                const gap = total - player.officialPoints;
                const hasUnknown = player.results.some(
                    (result) =>
                        result.points === null &&
                        countsFrom(result) <= date &&
                        date < countsUntil(result),
                );
                line.averageGap += Math.abs(gap) / players.length;
                if (hasUnknown) line.incomplete++;
                if (gap === 0) line.exact++;
                else {
                    if (Math.abs(gap) <= player.officialPoints / 100) {
                        line.close++;
                    }
                    issues.push({
                        kind: "ranking-gap",
                        key: `${date} ${player.player.firstName} ${player.player.lastName}`,
                        detail: `${gap > 0 ? "+" : ""}${gap} of ${player.officialPoints}`,
                    });
                }
            }
            line.averageGap = Math.round(line.averageGap);
            accuracy.push(line);
        }
        const rowsRead = accuracy.reduce(
            (sum, { players }) => sum + players,
            0,
        );
        return { rowsRead, rowsLoaded: 0, issues, accuracy };
    }
}
