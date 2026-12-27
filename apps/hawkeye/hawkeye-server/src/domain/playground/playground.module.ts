import { SqlReaderModule } from "@/infrastructure/postgres/sql-reader.module";
import { Module } from "@nestjs/common";
import { RunPlaygroundQueryUseCase } from "../use-cases/query/run-playground-query.use-case";

@Module({
    imports: [SqlReaderModule],
    providers: [RunPlaygroundQueryUseCase],
    exports: [RunPlaygroundQueryUseCase],
})
export class PlaygroundDomainModule {}
