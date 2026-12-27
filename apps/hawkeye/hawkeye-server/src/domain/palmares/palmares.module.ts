import { RepositoriesModule } from "@/infrastructure/postgres/repositories.module";
import { Module } from "@nestjs/common";
import { FetchPalmaresAddressesUseCase } from "../use-cases/query/fetch-palmares-addresses.use-case";
import { FetchSeasonPalmaresUseCase } from "../use-cases/query/fetch-season-palmares.use-case";
import { FetchSeasonsUseCase } from "../use-cases/query/fetch-seasons.use-case";
import { FetchTournamentDrawUseCase } from "../use-cases/query/fetch-tournament-draw.use-case";

const USE_CASES = [
    FetchSeasonsUseCase,
    FetchSeasonPalmaresUseCase,
    FetchTournamentDrawUseCase,
    FetchPalmaresAddressesUseCase,
];

@Module({
    imports: [RepositoriesModule],
    providers: USE_CASES,
    exports: USE_CASES,
})
export class PalmaresDomainModule {}
