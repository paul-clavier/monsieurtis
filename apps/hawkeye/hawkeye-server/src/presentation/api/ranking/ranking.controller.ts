import { FetchPlayerRankingUseCase } from "@/domain/use-cases/query/fetch-player-ranking.use-case";
import { FetchRankingUseCase } from "@/domain/use-cases/query/fetch-ranking.use-case";
import type {
    PlayerRanking,
    Ranking,
} from "@monsieurtis/hawkeye-interfaces/domain/ranking.entity";
import {
    RankingFilters,
    type RankingFiltersDTO,
} from "@monsieurtis/hawkeye-interfaces/dto/ranking.dto";
import { RequireAuth, RequireScope } from "@monsieurtis/ory-nest";
import { Controller, Get, Param, ParseIntPipe, Query } from "@nestjs/common";
import { ZodValidationPipe } from "nestjs-zod";

const today = () => new Date().toISOString().slice(0, 10);

@Controller("rankings")
@RequireAuth()
@RequireScope("hawkeye:read")
export class RankingController {
    constructor(
        private readonly fetchRanking: FetchRankingUseCase,
        private readonly fetchPlayerRanking: FetchPlayerRankingUseCase,
    ) {}

    /** The live ranking, or the points won between two dates. */
    @Get()
    findAll(
        @Query(new ZodValidationPipe(RankingFilters))
        filters: RankingFiltersDTO,
    ): Promise<Ranking> {
        return this.fetchRanking.execute({ ...filters, today: today() });
    }

    /** What makes the points of a player, by tournament. */
    @Get("players/:playerId")
    findPlayer(
        @Param("playerId", ParseIntPipe) playerId: number,
        @Query(new ZodValidationPipe(RankingFilters))
        filters: RankingFiltersDTO,
    ): Promise<PlayerRanking> {
        return this.fetchPlayerRanking.execute({
            ...filters,
            playerId,
            today: today(),
        });
    }
}
