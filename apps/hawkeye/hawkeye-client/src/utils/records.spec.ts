import type { RecordHolder } from "@monsieurtis/hawkeye-interfaces/domain/record.entity";
import { describe, expect, it } from "vitest";
import { describeHolder, findRecords, formatRecord } from "./records";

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
    it("writes a value with its unit", () => {
        expect(formatRecord(665, "minutes")).toBe("11 h 05");
        expect(formatRecord(6929, "days")).toBe("18 y 354 d");
        expect(formatRecord(83, "percent")).toBe("83.0%");
        expect(formatRecord(14663, "count")).toBe("14,663");
    });

    it("says when, without repeating a season", () => {
        expect(describeHolder(holder)).toBe("2005–2022");
        expect(describeHolder({ ...holder, detail: "Roland Garros" })).toBe(
            "Roland Garros, 2005–2022",
        );
        expect(describeHolder({ ...holder, detail: "2006" })).toBe("2006");
        expect(describeHolder({ ...holder, to: holder.from })).toBe(
            "23 May 2005",
        );
    });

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
