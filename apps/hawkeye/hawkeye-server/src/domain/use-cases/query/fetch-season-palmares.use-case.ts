import { PALMARES_REPOSITORY } from "@/domain/injection-tokens";
import type { PalmaresRepository } from "@/domain/palmares/palmares.repository";
import { slugsOf } from "@/domain/palmares/slug";
import type { TournamentFilter } from "@/domain/ranking/ranking.repository";
import type { PalmaresTournamentWithFinal } from "@monsieurtis/hawkeye-interfaces/domain/palmares.entity";
import { Inject, Injectable } from "@nestjs/common";
import type { UseCase } from "../use-case";

export type FetchSeasonPalmaresPort = TournamentFilter & { season: number };

/** The tournaments of a season by date, with their finals. */
@Injectable()
export class FetchSeasonPalmaresUseCase implements UseCase<
    FetchSeasonPalmaresPort,
    PalmaresTournamentWithFinal[]
> {
    constructor(
        @Inject(PALMARES_REPOSITORY)
        private readonly palmares: PalmaresRepository,
    ) {}

    async execute({
        season,
        ...filter
    }: FetchSeasonPalmaresPort): Promise<PalmaresTournamentWithFinal[]> {
        const [names, tournaments] = await Promise.all([
            this.palmares.findNames({ season }),
            this.palmares.findSeason(season, filter),
        ]);
        const slugs = slugsOf(names);
        return tournaments.map((tournament) => ({
            ...tournament,
            slug: slugs.get(tournament.id)!,
        }));
    }
}
