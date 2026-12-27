import { PALMARES_REPOSITORY } from "@/domain/injection-tokens";
import type { PalmaresRepository } from "@/domain/palmares/palmares.repository";
import { Inject, Injectable } from "@nestjs/common";
import type { UseCase } from "../use-case";

@Injectable()
export class FetchSeasonsUseCase implements UseCase<void, number[]> {
    constructor(
        @Inject(PALMARES_REPOSITORY)
        private readonly palmares: PalmaresRepository,
    ) {}

    execute(): Promise<number[]> {
        return this.palmares.findSeasons();
    }
}
