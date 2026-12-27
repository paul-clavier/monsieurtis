import type { RecordHolder } from "@monsieurtis/hawkeye-interfaces/domain/record.entity";
import type { RecordDefinition } from "./record.catalog";

export interface RecordRepository {
    /** Works out who holds each record. Gives the number of holders. */
    refresh: (records: RecordDefinition[]) => Promise<number>;
    /** Works out the career of each player. Gives how many changed. */
    refreshCareers: () => Promise<number>;
    /** By id of record, best first. */
    findHolders: () => Promise<Map<string, RecordHolder[]>>;
}
