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
import {
    Controller,
    Get,
    Header,
    Param,
    ParseIntPipe,
    Query,
} from "@nestjs/common";
import { ZodValidationPipe } from "nestjs-zod";
import { CACHED } from "../cache";

const today = () => new Date().toISOString().slice(0, 10);

@Controller("rankings")
export class RankingController {
    constructor(
        private readonly fetchRanking: FetchRankingUseCase,
        private readonly fetchPlayerRanking: FetchPlayerRankingUseCase,
    ) {}

    /** The live ranking, or the points won between two dates. */
    @Get()
    @Header(...CACHED)
    findAll(
        @Query(new ZodValidationPipe(RankingFilters))
        filters: RankingFiltersDTO,
    ): Promise<Ranking> {
        return this.fetchRanking.execute({ ...filters, today: today() });
    }

    /** What makes the points of a player, by tournament. */
    @Get("players/:playerId")
    @Header(...CACHED)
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
