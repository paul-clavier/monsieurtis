import { nameOf } from "@monsieurtis/hawkeye-interfaces/domain/format";
import type {
    RecordTag,
    TennisRecordWithHolders,
} from "@monsieurtis/hawkeye-interfaces/domain/record.entity";
import { RECORD_TAGS } from "@monsieurtis/hawkeye-interfaces/domain/record.entity";
import { z } from "zod";

/** What the page shows, kept in its address. */
export const RecordsSearch = z.object({
    /** A record has them all. */
    tags: z.array(z.enum(RECORD_TAGS)).optional().catch(undefined),
    /** In its title, or the name of who holds it. */
    search: z.string().optional().catch(undefined),
});
export type RecordsSearch = z.infer<typeof RecordsSearch>;

export function findRecords(
    records: TennisRecordWithHolders[],
    { tags = [], search = "" }: RecordsSearch,
): TennisRecordWithHolders[] {
    const text = search.trim().toLowerCase();
    return records.filter(
        (record) =>
            tags.every((tag) => record.tags.includes(tag)) &&
            (record.title.toLowerCase().includes(text) ||
                record.holders.some((holder) =>
                    nameOf(holder.player).toLowerCase().includes(text),
                )),
    );
}

/** Those that would leave some records, with the ones chosen. */
export const usefulTags = (records: TennisRecordWithHolders[]) =>
    new Set<RecordTag>(records.flatMap(({ tags }) => tags));
