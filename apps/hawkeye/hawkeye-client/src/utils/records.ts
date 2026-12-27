import type {
    RecordHolder,
    RecordTag,
    RecordUnit,
    TennisRecordWithHolders,
} from "@monsieurtis/hawkeye-interfaces/domain/record.entity";
import { RECORD_TAGS } from "@monsieurtis/hawkeye-interfaces/domain/record.entity";
import { z } from "zod";
import { formatDate } from "./format";

/** What the page shows, kept in its address. */
export const RecordsSearch = z.object({
    /** A record has them all. */
    tags: z.array(z.enum(RECORD_TAGS)).optional().catch(undefined),
    /** In its title, or the name of who holds it. */
    search: z.string().optional().catch(undefined),
});
export type RecordsSearch = z.infer<typeof RecordsSearch>;

const DAYS_A_YEAR = 365.25;
const numbers = new Intl.NumberFormat("en", { maximumFractionDigits: 1 });

export function formatRecord(value: number, unit: RecordUnit): string {
    switch (unit) {
        case "count":
            return numbers.format(value);
        case "percent":
            return `${value.toFixed(1)}%`;
        case "km/h":
            return `${value} km/h`;
        case "minutes":
            return `${Math.floor(value / 60)} h ${String(value % 60).padStart(2, "0")}`;
        case "days": {
            const years = Math.floor(value / DAYS_A_YEAR);
            const days = Math.floor(value - years * DAYS_A_YEAR);
            return `${years} y ${days} d`;
        }
    }
}

export const nameOf = ({ player }: Pick<RecordHolder, "player">) =>
    `${player.firstName} ${player.lastName}`;

/** Where and when it was done. */
export function describeHolder(holder: RecordHolder): string {
    const { tournament, detail, from, to } = holder;
    if (tournament) return `${tournament.name} ${tournament.season}`;
    // A season says when by itself.
    if (detail && /^\d{4}$/.test(detail)) return detail;
    const years = [from?.slice(0, 4), to?.slice(0, 4)];
    const when =
        from === to && from
            ? formatDate(from)
            : years[0] === years[1]
              ? (years[0] ?? "")
              : years.join("–");
    return detail ? `${detail}, ${when}` : when;
}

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
                    nameOf(holder).toLowerCase().includes(text),
                )),
    );
}

/** Those that would leave some records, with the ones chosen. */
export const usefulTags = (records: TennisRecordWithHolders[]) =>
    new Set<RecordTag>(records.flatMap(({ tags }) => tags));
