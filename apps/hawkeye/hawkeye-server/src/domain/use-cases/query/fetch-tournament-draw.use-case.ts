import { PALMARES_REPOSITORY } from "@/domain/injection-tokens";
import { TournamentNotFoundError } from "@/domain/palmares/palmares.error";
import type { PalmaresRepository } from "@/domain/palmares/palmares.repository";
import { slugsOf, toSlug } from "@/domain/palmares/slug";
import {
    type PalmaresTournamentWithDraw,
    TOUR_CATEGORIES,
} from "@monsieurtis/hawkeye-interfaces/domain/palmares.entity";
import { Inject, Injectable } from "@nestjs/common";
import type { UseCase } from "../use-case";

export interface FetchTournamentDrawPort {
    season: number;
    slug: string;
}

@Injectable()
export class FetchTournamentDrawUseCase implements UseCase<
    FetchTournamentDrawPort,
    PalmaresTournamentWithDraw
> {
    constructor(
        @Inject(PALMARES_REPOSITORY)
        private readonly palmares: PalmaresRepository,
    ) {}

    async execute({
        season,
        slug,
    }: FetchTournamentDrawPort): Promise<PalmaresTournamentWithDraw> {
        const names = await this.palmares.findNames({ season });
        const slugs = slugsOf(names);
        const found = names.find(({ id }) => slugs.get(id) === slug);
        if (!found) throw new TournamentNotFoundError(season, slug);
        // Below the tour, one name is not always one event.
        const isOfTour = TOUR_CATEGORIES.includes(found.category);
        const [draw, editions] = await Promise.all([
            this.palmares.findDraw(found.id),
            isOfTour
                ? this.palmares.findEditions(found.name, TOUR_CATEGORIES)
                : [],
        ]);
        if (!draw) throw new TournamentNotFoundError(season, slug);
        return {
            ...draw,
            slug,
            editions: editions.map((edition) => ({
                ...edition,
                slug: toSlug(edition),
            })),
        };
    }
}
