import {
    PLAYER_REPOSITORY,
    RANKING_REPOSITORY,
} from "@/domain/injection-tokens";
import { PlayerNotFoundError } from "@/domain/player/player.error";
import type { PlayerRepository } from "@/domain/player/player.repository";
import { LiveRankingService } from "@/domain/ranking/live-ranking.service";
import { countsUntil } from "@/domain/ranking/ranking.calculator";
import type { RankingRepository } from "@/domain/ranking/ranking.repository";
import type {
    PlayerRanking,
    PlayerResult,
} from "@monsieurtis/hawkeye-interfaces/domain/ranking.entity";
import { Inject, Injectable } from "@nestjs/common";
import type { UseCase } from "../use-case";
import { type FetchRankingPort, matches } from "./fetch-ranking.use-case";

export type FetchPlayerRankingPort = Omit<
    FetchRankingPort,
    "search" | "limit"
> & { playerId: number };

const totalOf = (results: PlayerResult[]) =>
    results.reduce(
        (sum, { isCounted, points }) => sum + (isCounted ? (points ?? 0) : 0),
        0,
    );

@Injectable()
export class FetchPlayerRankingUseCase implements UseCase<
    FetchPlayerRankingPort,
    PlayerRanking
> {
    constructor(
        private readonly live: LiveRankingService,
        @Inject(RANKING_REPOSITORY)
        private readonly rankings: RankingRepository,
        @Inject(PLAYER_REPOSITORY) private readonly players: PlayerRepository,
    ) {}

    async execute(port: FetchPlayerRankingPort): Promise<PlayerRanking> {
        const { playerId, from, to, today, categories, surfaces } = port;
        const filter = { categories, surfaces };
        if (from && to) {
            const found = await this.players.findById(playerId);
            if (!found) throw new PlayerNotFoundError(playerId);
            const { id, firstName, lastName, country } = found;
            const player = { id, firstName, lastName, country };
            const results = await this.rankings.findPlayerPeriod(playerId, {
                ...filter,
                from,
                to,
            });
            const total = totalOf(results);
            return { player, results, total, livePoints: null };
        }
        const { players } = await this.live.get(today);
        const entry = players.find(({ player }) => player.id === playerId);
        if (!entry) throw new PlayerNotFoundError(playerId);
        const results = entry.results
            .filter((result) => matches(filter, result))
            .map((result) => ({
                tournamentId: result.tournamentId,
                name: result.name,
                label: result.label,
                category: result.category,
                surface: result.surface,
                startsOn: result.startsOn,
                reached: result.reached,
                points: result.isUnknown ? null : result.points,
                isCounted: result.isCounted,
                dropsOn: countsUntil(result),
            }));
        const { player, points } = entry;
        return { player, results, total: totalOf(results), livePoints: points };
    }
}
