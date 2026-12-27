import type { ImportReport } from "@/domain/import-run/import-run.repository";
import { RECORD_REPOSITORY } from "@/domain/injection-tokens";
import { RECORDS } from "@/domain/record/record.catalog";
import type { RecordRepository } from "@/domain/record/record.repository";
import { Inject, Injectable } from "@nestjs/common";
import type { UseCase } from "../use-case";

/** Works out the records and the careers again, from all the matches. */
@Injectable()
export class RefreshRecordsUseCase implements UseCase<void, ImportReport> {
    constructor(
        @Inject(RECORD_REPOSITORY) private readonly records: RecordRepository,
    ) {}

    async execute(): Promise<ImportReport> {
        const holders = await this.records.refresh(RECORDS);
        const careers = await this.records.refreshCareers();
        return {
            rowsRead: RECORDS.length,
            rowsLoaded: holders + careers,
            issues: [],
        };
    }
}
