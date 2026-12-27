import { describe, expect, it } from "vitest";
import { sortedBy } from "./sort";

describe("sortedBy", () => {
    it("puts unknown values last both ways, and keeps the order of equals", () => {
        const rows = [
            { id: "a", points: null },
            { id: "b", points: 10 },
            { id: "c", points: 200 },
            { id: "d", points: 10 },
        ];
        const read = (direction: "asc" | "desc") =>
            sortedBy(rows, ({ points }) => points, direction)
                .map(({ id }) => id)
                .join("");
        expect(read("asc")).toBe("bdca");
        expect(read("desc")).toBe("cbda");
    });
});
