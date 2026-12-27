import { RECORD_REPOSITORY } from "@/domain/injection-tokens";
import { RECORDS } from "@/domain/record/record.catalog";
import type { RecordRepository } from "@/domain/record/record.repository";
import type { TennisRecordWithHolders } from "@monsieurtis/hawkeye-interfaces/domain/record.entity";
import { Inject, Injectable } from "@nestjs/common";
import type { UseCase } from "../use-case";

@Injectable()
export class FetchRecordsUseCase implements UseCase<
    void,
    TennisRecordWithHolders[]
> {
    constructor(
        @Inject(RECORD_REPOSITORY) private readonly records: RecordRepository,
    ) {}

    async execute(): Promise<TennisRecordWithHolders[]> {
        const holders = await this.records.findHolders();
        return RECORDS.flatMap(({ id, title, note, tags, unit }) => {
            const held = holders.get(id);
            return held ? [{ id, title, note, tags, unit, holders: held }] : [];
        });
    }
}
