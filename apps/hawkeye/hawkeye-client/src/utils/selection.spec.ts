import { describe, expect, it } from "vitest";
import { boundsOf, toTabs, totalsOf } from "./selection";

describe("selection", () => {
    it("is the same whichever way it was dragged", () => {
        const a = { line: 5, column: 1 };
        const b = { line: 2, column: 3 };
        expect(boundsOf({ from: a, to: b })).toEqual(
            boundsOf({ from: b, to: a }),
        );
    });

    it("pastes one cell in one cell", () => {
        expect(
            toTabs([
                ["a\tb", 1],
                [null, true],
            ]),
        ).toBe("a b\t1\n\ttrue");
    });

    it("counts what is filled, and adds up numbers only", () => {
        expect(totalsOf(["x", 2, null, 4])).toEqual({
            count: 3,
            sum: 6,
            average: 3,
            min: 2,
            max: 4,
        });
        expect(totalsOf(["x", null]).sum).toBeNull();
    });
});
