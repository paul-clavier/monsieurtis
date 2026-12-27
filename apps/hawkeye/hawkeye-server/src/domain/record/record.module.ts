import { RepositoriesModule } from "@/infrastructure/postgres/repositories.module";
import { Module } from "@nestjs/common";
import { FetchRecordsUseCase } from "../use-cases/query/fetch-records.use-case";

@Module({
    imports: [RepositoriesModule],
    providers: [FetchRecordsUseCase],
    exports: [FetchRecordsUseCase],
})
export class RecordDomainModule {}
