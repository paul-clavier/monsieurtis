import { RepositoriesModule } from "@/infrastructure/postgres/repositories.module";
import { Module } from "@nestjs/common";
import { FetchPlayerRankingUseCase } from "../use-cases/query/fetch-player-ranking.use-case";
import { FetchRankingUseCase } from "../use-cases/query/fetch-ranking.use-case";
import { LiveRankingService } from "./live-ranking.service";

const USE_CASES = [FetchRankingUseCase, FetchPlayerRankingUseCase];

@Module({
    imports: [RepositoriesModule],
    providers: [LiveRankingService, ...USE_CASES],
    exports: USE_CASES,
})
export class RankingDomainModule {}
