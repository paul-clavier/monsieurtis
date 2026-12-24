import { mkdtempSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { decideFile, hasSkill, isInside, realPath } from "./grants";

it("hasSkill follows the profile, then includeAll", () => {
    expect(hasSkill({ includeAll: true, skills: { a: false } }, "a")).toBe(
        false,
    );
    expect(hasSkill({ includeAll: true, skills: {} }, "a")).toBe(true);
    expect(hasSkill({ includeAll: false, skills: {} }, "a")).toBe(false);
});

describe("decideFile", () => {
    const base = {
        mode: "on" as const,
        folder: "/work/app",
        ownFolder: false,
        protectedPaths: ["/home/.kube"],
        recursive: false,
    };

    it("allows the session's folder and asks outside it", () => {
        expect(decideFile({ ...base, path: "/work/app/a" }).decision).toBe(
            "allow",
        );
        expect(decideFile({ ...base, path: "/work/apple" }).decision).toBe(
            "ask",
        );
    });

    it("asks inside a folder of the user's when the profile says so", () => {
        const input = { ...base, mode: "ask" as const, path: "/work/app/a" };
        expect(decideFile(input).decision).toBe("ask");
        expect(decideFile({ ...input, ownFolder: true }).decision).toBe(
            "allow",
        );
    });

    it("denies protected paths, and searches that would go through them", () => {
        expect(
            decideFile({ ...base, path: "/home/.kube/config" }).decision,
        ).toBe("deny");
        expect(
            decideFile({ ...base, path: "/home", recursive: true }).decision,
        ).toBe("deny");
    });
});

it("isInside isn't fooled by names that start the same", () => {
    expect(isInside("/a/b", "/a/b/c")).toBe(true);
    expect(isInside("/a/b", "/a/bc")).toBe(false);
    expect(isInside("/a/b", "/a")).toBe(false);
});

it("realPath follows links, for files that don't exist yet too", () => {
    const folder = realPath(mkdtempSync(join(tmpdir(), "kuma-")));
    symlinkSync("/usr", join(folder, "link"));
    expect(realPath(join(folder, "link", "new", "file"))).toBe("/usr/new/file");
});
