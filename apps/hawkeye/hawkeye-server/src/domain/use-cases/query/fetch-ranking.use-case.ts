import { RANKING_REPOSITORY } from "@/domain/injection-tokens";
import type { LivePlayer } from "@/domain/ranking/live-ranking";
import { LiveRankingService } from "@/domain/ranking/live-ranking.service";
import type { CountedResult } from "@/domain/ranking/ranking.calculator";
import type {
    RankingRepository,
    TournamentFilter,
} from "@/domain/ranking/ranking.repository";
import { toKey } from "@/utils/text";
import type {
    PointsSplit,
    Ranking,
    RankingRow,
} from "@monsieurtis/hawkeye-interfaces/domain/ranking.entity";
import { Inject, Injectable } from "@nestjs/common";
import type { UseCase } from "../use-case";

export type FetchRankingPort = TournamentFilter & {
    /** Both or none: the points won in a period, or the live ranking. */
    from?: string;
    to?: string;
    search: string;
    limit: number;
    today: string;
};

@Injectable()
export class FetchRankingUseCase implements UseCase<FetchRankingPort, Ranking> {
    constructor(
        private readonly live: LiveRankingService,
        @Inject(RANKING_REPOSITORY)
        private readonly rankings: RankingRepository,
    ) {}

    async execute(port: FetchRankingPort): Promise<Ranking> {
        const { from, to, search, limit, today, ...filter } = port;
        if (from && to) {
            const { total, rows } = await this.rankings.findPeriod(
                { ...filter, from, to },
                search,
                limit,
            );
            const official = { officialRank: null, officialPoints: null };
            return {
                live: null,
                total,
                rows: rows.map((row) => ({ ...row, ...official })),
            };
        }
        const { players, officialDate, date } = await this.live.get(today);
        const key = toKey(search);
        const rows = rankPlayers(players, filter).filter(({ player }) =>
            toKey(`${player.firstName} ${player.lastName}`).includes(key),
        );
        return {
            live: { officialDate, date },
            total: rows.length,
            rows: rows.slice(0, limit),
        };
    }
}

export const matches = (
    { categories, surfaces }: TournamentFilter,
    { category, surface }: Pick<CountedResult, "category" | "surface">,
) =>
    (categories.length === 0 || categories.includes(category)) &&
    (surfaces.length === 0 || (!!surface && surfaces.includes(surface)));

/** With a filter, by the points that count in what it lets through. */
export function rankPlayers(
    players: LivePlayer[],
    filter: TournamentFilter,
): RankingRow[] {
    const isFiltered =
        filter.categories.length > 0 || filter.surfaces.length > 0;
    const rows = players.map((entry) => {
        const { player, officialRank, officialPoints } = entry;
        const counted = entry.results.filter(
            (result) => result.isCounted && matches(filter, result),
        );
        const splits = toSplits(counted);
        return {
            player,
            officialRank,
            officialPoints,
            points: isFiltered
                ? splits.reduce((sum, { points }) => sum + points, 0)
                : entry.points,
            splits,
            tournaments: counted.length,
            unknown: counted.filter(({ isUnknown }) => isUnknown).length,
        };
    });
    const ranked = rows
        .filter(({ points }) => points > 0)
        .sort((a, b) => b.points - a.points);
    return ranked.map((row, i) => ({
        ...row,
        // The ATP tells equal players apart, and they come in that order.
        // For a filter, the same points are the same rank.
        rank:
            1 +
            (isFiltered
                ? ranked.findIndex(({ points }) => points === row.points)
                : i),
    }));
}

function toSplits(results: CountedResult[]): PointsSplit[] {
    const splits = new Map<string, PointsSplit>();
    for (const { name: tournament, category, surface, points } of results) {
        if (!points) continue;
        const key = `${tournament} ${category} ${surface}`;
        const split = splits.get(key) ?? {
            tournament,
            category,
            surface,
            points: 0,
        };
        split.points += points;
        splits.set(key, split);
    }
    return [...splits.values()];
}
