import { describe, expect, it } from "vitest";
import { parseCsv } from "./csv";

describe("parseCsv", () => {
    it("reads quotes, line ends and missing cells", () => {
        expect(parseCsv('a,b\r\n1,"x, ""y"""\n2\n')).toEqual([
            { a: "1", b: 'x, "y"' },
            { a: "2", b: "" },
        ]);
    });

    it("reads a line break within quotes", () => {
        expect(parseCsv('a,b\n"1\n2",3\n4,5')).toEqual([
            { a: "1\n2", b: "3" },
            { a: "4", b: "5" },
        ]);
    });
});
