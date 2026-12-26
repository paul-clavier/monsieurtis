import { describe, expect, it } from "vitest";
import {
    allSourceFiles,
    pointSourceFiles,
    recentMatchFiles,
} from "./source-file";

const keysOf = (files: { key: string }[]) => files.map(({ key }) => key);

describe("allSourceFiles", () => {
    it("goes on in a new season, with the last events of the one before", () => {
        const files = allSourceFiles(2026, 2027, "2027-01-03");
        const keys = keysOf(files);
        expect(keys).toContain("tennismylife/2027.csv");
        expect(keys).toContain("espn/scoreboard-2027-01.json");
        expect(keys).toContain("espn/rankings-2027-1.json");
        expect(keys).not.toContain("espn/scoreboard-2027-02.json");
        const last = files.find(({ key }) => key === "tennismylife/2026.csv");
        expect(last?.isLive).toBe(true);
        // Nobody has a file for a season before its first match.
        const isRequired = (file: { isOptional?: boolean; key: string }) =>
            file.key.includes("2027") &&
            !file.isOptional &&
            !file.key.startsWith("espn/scoreboard");
        expect(files.filter(isRequired)).toEqual([]);
    });

    it("leaves seasons of the archive to the archive", () => {
        expect(recentMatchFiles(2025, 2026)).toEqual([]);
    });
});

describe("pointSourceFiles", () => {
    it("has the Slams of the seasons that have points", () => {
        const slams = (from: number, to: number) =>
            keysOf(pointSourceFiles(from, to)).filter((key) =>
                key.includes("slam_pointbypoint"),
            ).length;
        expect(slams(2026, 2027)).toBe(0);
        expect(slams(2024, 2026)).toBe(8);
    });
});
