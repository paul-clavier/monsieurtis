import { describe, expect, it } from "vitest";
import { describeHolder, formatRecord } from "./format";
import type { RecordHolder } from "./record.entity";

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

describe("format", () => {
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
});
