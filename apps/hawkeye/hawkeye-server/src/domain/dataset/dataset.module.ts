import { RepositoriesModule } from "@/infrastructure/postgres/repositories.module";
import { Module } from "@nestjs/common";
import { CountDatasetRowsUseCase } from "../use-cases/query/count-dataset-rows.use-case";
import { FetchDatasetGroupsUseCase } from "../use-cases/query/fetch-dataset-groups.use-case";
import { FetchDatasetRowsUseCase } from "../use-cases/query/fetch-dataset-rows.use-case";

const USE_CASES = [
    FetchDatasetRowsUseCase,
    FetchDatasetGroupsUseCase,
    CountDatasetRowsUseCase,
];

@Module({
    imports: [RepositoriesModule],
    providers: USE_CASES,
    exports: USE_CASES,
})
export class DatasetDomainModule {}
