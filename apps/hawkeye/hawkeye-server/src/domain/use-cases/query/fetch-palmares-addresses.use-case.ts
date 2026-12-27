import { PALMARES_REPOSITORY } from "@/domain/injection-tokens";
import type { PalmaresRepository } from "@/domain/palmares/palmares.repository";
import { slugsOf } from "@/domain/palmares/slug";
import {
    type PalmaresTournament,
    TOUR_CATEGORIES,
} from "@monsieurtis/hawkeye-interfaces/domain/palmares.entity";
import { Inject, Injectable } from "@nestjs/common";
import type { UseCase } from "../use-case";

export type FetchPalmaresAddressesResult = Pick<
    PalmaresTournament,
    "season" | "slug"
>[];

/** Where each tournament of the tour is, for search engines. */
@Injectable()
export class FetchPalmaresAddressesUseCase implements UseCase<
    void,
    FetchPalmaresAddressesResult
> {
    constructor(
        @Inject(PALMARES_REPOSITORY)
        private readonly palmares: PalmaresRepository,
    ) {}

    async execute(): Promise<FetchPalmaresAddressesResult> {
        const names = await this.palmares.findNames({
            categories: TOUR_CATEGORIES,
        });
        const slugs = slugsOf(names);
        return names.map(({ id, season }) => ({
            season,
            slug: slugs.get(id)!,
        }));
    }
}
