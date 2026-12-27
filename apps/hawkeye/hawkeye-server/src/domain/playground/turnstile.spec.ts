import { LimitError } from "@/utils/errors";
import { describe, expect, it } from "vitest";
import { Turnstile } from "./turnstile";

const never = () => new Promise<never>(() => {});
const done = () => Promise.resolve("done");

describe("Turnstile", () => {
    it("runs one thing at a time for a visitor", async () => {
        const turnstile = new Turnstile({ running: 2, perMinute: 9 });
        void turnstile.pass("a", never);
        await expect(turnstile.pass("a", done)).rejects.toThrow(LimitError);
        await expect(turnstile.pass("b", done)).resolves.toBe("done");
    });

    it("keeps room for the others", async () => {
        const turnstile = new Turnstile({ running: 2, perMinute: 9 });
        void turnstile.pass("a", never);
        void turnstile.pass("b", never);
        await expect(turnstile.pass("c", done)).rejects.toThrow(LimitError);
    });

    it("lets go after a failure", async () => {
        const turnstile = new Turnstile({ running: 1, perMinute: 9 });
        const fail = () => Promise.reject(new Error("no"));
        await expect(turnstile.pass("a", fail)).rejects.toThrow("no");
        await expect(turnstile.pass("a", done)).resolves.toBe("done");
    });

    it("counts by the minute", async () => {
        let now = 0;
        const turnstile = new Turnstile(
            { running: 2, perMinute: 2 },
            () => now,
        );
        await turnstile.pass("a", done);
        await turnstile.pass("a", done);
        await expect(turnstile.pass("a", done)).rejects.toThrow(LimitError);
        await expect(turnstile.pass("b", done)).resolves.toBe("done");
        now = 60_000;
        await expect(turnstile.pass("a", done)).resolves.toBe("done");
    });
});
