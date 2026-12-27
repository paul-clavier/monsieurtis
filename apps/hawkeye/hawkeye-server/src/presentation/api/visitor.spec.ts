import { describe, expect, it } from "vitest";
import { hashOfDay } from "./visitor";

describe("hashOfDay", () => {
    it("is the same for one person, for a day", () => {
        const hash = hashOfDay("ada", "secret", "2026-12-27");
        expect(hashOfDay("ada", "secret", "2026-12-27")).toBe(hash);
        expect(hashOfDay("bob", "secret", "2026-12-27")).not.toBe(hash);
        expect(hashOfDay("ada", "secret", "2026-12-28")).not.toBe(hash);
        expect(hashOfDay("ada", "other", "2026-12-27")).not.toBe(hash);
    });
});
