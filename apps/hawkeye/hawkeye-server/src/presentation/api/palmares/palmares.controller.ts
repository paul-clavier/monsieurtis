import { FetchSeasonPalmaresUseCase } from "@/domain/use-cases/query/fetch-season-palmares.use-case";
import { FetchSeasonsUseCase } from "@/domain/use-cases/query/fetch-seasons.use-case";
import { FetchTournamentDrawUseCase } from "@/domain/use-cases/query/fetch-tournament-draw.use-case";
import type {
    PalmaresTournamentWithDraw,
    PalmaresTournamentWithFinal,
} from "@monsieurtis/hawkeye-interfaces/domain/palmares.entity";
import {
    PalmaresFilters,
    type PalmaresFiltersDTO,
} from "@monsieurtis/hawkeye-interfaces/dto/palmares.dto";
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

@Controller("palmares")
export class PalmaresController {
    constructor(
        private readonly fetchSeasons: FetchSeasonsUseCase,
        private readonly fetchSeason: FetchSeasonPalmaresUseCase,
        private readonly fetchDraw: FetchTournamentDrawUseCase,
    ) {}

    /** The seasons there are, last first. */
    @Get()
    @Header(...CACHED)
    findSeasons(): Promise<number[]> {
        return this.fetchSeasons.execute();
    }

    @Get(":season")
    @Header(...CACHED)
    findSeason(
        @Param("season", ParseIntPipe) season: number,
        @Query(new ZodValidationPipe(PalmaresFilters))
        filters: PalmaresFiltersDTO,
    ): Promise<PalmaresTournamentWithFinal[]> {
        return this.fetchSeason.execute({ season, ...filters });
    }

    @Get(":season/:slug")
    @Header(...CACHED)
    findDraw(
        @Param("season", ParseIntPipe) season: number,
        @Param("slug") slug: string,
    ): Promise<PalmaresTournamentWithDraw> {
        return this.fetchDraw.execute({ season, slug });
    }
}
