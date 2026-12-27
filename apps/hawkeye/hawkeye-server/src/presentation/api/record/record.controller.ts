import { FetchRecordsUseCase } from "@/domain/use-cases/query/fetch-records.use-case";
import type { TennisRecordWithHolders } from "@monsieurtis/hawkeye-interfaces/domain/record.entity";
import { Controller, Get, Header } from "@nestjs/common";
import { CACHED } from "../cache";

@Controller("records")
export class RecordController {
    constructor(private readonly fetchRecords: FetchRecordsUseCase) {}

    /** All of them, each with its ten best. */
    @Get()
    @Header(...CACHED)
    findAll(): Promise<TennisRecordWithHolders[]> {
        return this.fetchRecords.execute();
    }
}
