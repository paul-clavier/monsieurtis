import { describe, expect, it } from "vitest";
import { parseChartedPoint } from "./charting.parser";

describe("parseChartedPoint", () => {
    it.each([
        ["4*", "", "ACE", 1, 1],
        ["6#", "", "UNRETURNED_SERVE", 1, 1],
        ["6s2n#", "", "UNRETURNED_SERVE", 1, 1],
        ["4d", "6w", "DOUBLE_FAULT", 2, 0],
        ["5b28f1*", "", "WINNER", 1, 3],
        ["4n", "5f28b2f3n@", "UNFORCED_ERROR", 2, 3],
        ["c4f18b2w#", "", "FORCED_ERROR", 1, 2],
        ["5+b28v1*", "", "WINNER", 1, 3],
        ["S", "", "UNKNOWN", null, null],
    ])("reads %j %j as %s", (first, second, outcome, serveNo, rallyLength) => {
        expect(parseChartedPoint(first, second)).toEqual({
            outcome,
            serveNo,
            rallyLength,
        });
    });
});
