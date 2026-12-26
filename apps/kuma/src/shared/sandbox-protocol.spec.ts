import { describe, expect, it } from "vitest";
import type { FromSandbox } from "./sandbox-protocol";
import { assemble, pieces } from "./sandbox-protocol";

describe("the messages of a sandbox", () => {
    it("go through in pieces that Modal carries, and come back whole", () => {
        const sent: FromSandbox[] = [
            { type: "errors", text: "" },
            { type: "output", data: "é+.".repeat(1_500_000) },
            { type: "exit", reason: null },
        ];
        const all = sent.flatMap(pieces);
        expect(all.length).toBeGreaterThan(5);
        for (const piece of all)
            expect(Buffer.byteLength(piece)).toBeLessThan(2 * 1024 * 1024);
        const received: FromSandbox[] = [];
        const put = assemble<FromSandbox>((m) => received.push(m));
        for (const piece of all) put(piece);
        expect(received).toEqual(sent);
    });
});
