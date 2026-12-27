import { RepositoriesModule } from "@/infrastructure/postgres/repositories.module";
import { RawStorageModule } from "@/infrastructure/raw-storage/raw-storage.module";
import { SourcesModule } from "@/infrastructure/sources/sources.module";
import { Module } from "@nestjs/common";
import { RecentSource } from "./source/recent-source.service";
import { SourceReader } from "./source/source-reader.service";
import { FetchSourcesUseCase } from "./use-cases/mutate/fetch-sources.use-case";
import { ImportMatchesUseCase } from "./use-cases/mutate/import-matches.use-case";
import { ImportPlayersUseCase } from "./use-cases/mutate/import-players.use-case";
import { ImportPointsUseCase } from "./use-cases/mutate/import-points.use-case";
import { ImportRankingsUseCase } from "./use-cases/mutate/import-rankings.use-case";
import { RefreshRecordsUseCase } from "./use-cases/mutate/refresh-records.use-case";
import { CheckRankingsUseCase } from "./use-cases/query/check-rankings.use-case";

const USE_CASES = [
    FetchSourcesUseCase,
    ImportPlayersUseCase,
    ImportRankingsUseCase,
    ImportMatchesUseCase,
    ImportPointsUseCase,
    RefreshRecordsUseCase,
    CheckRankingsUseCase,
];

@Module({
    imports: [RepositoriesModule, RawStorageModule, SourcesModule],
    providers: [SourceReader, RecentSource, ...USE_CASES],
    exports: [RepositoriesModule, ...USE_CASES],
})
export class ImportDomainModule {}
