import type { RecordHolder } from "@monsieurtis/hawkeye-interfaces/domain/record.entity";
import { describe, expect, it } from "vitest";
import { findRecords } from "./records";

const holder: RecordHolder = {
    rank: 1,
    player: { id: 1, firstName: "Rafael", lastName: "Nadal", country: "ESP" },
    value: 14,
    opponent: null,
    tournament: null,
    detail: null,
    from: "2005-05-23",
    to: "2022-05-23",
    isOngoing: false,
};

describe("records", () => {
    it("finds by every tag, and by title or name", () => {
        const record = {
            id: "a",
            title: "Most titles on clay",
            note: null,
            unit: "count",
            holders: [holder],
        } as const;
        const records = [
            { ...record, holders: [holder], tags: ["Titles", "Clay"] },
            { ...record, holders: [holder], tags: ["Titles"] },
        ] as Parameters<typeof findRecords>[0];
        expect(findRecords(records, { tags: ["Titles", "Clay"] })).toHaveLength(
            1,
        );
        expect(findRecords(records, { search: "nadal" })).toHaveLength(2);
        expect(findRecords(records, { search: "federer" })).toHaveLength(0);
    });
});
