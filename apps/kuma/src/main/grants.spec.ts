import { mkdtempSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
    decideFile,
    hasSkill,
    isInside,
    modeOf,
    realPath,
    terminalMayRun,
} from "./grants";

const git = {
    id: "cli-git",
    tools: [
        {
            name: "read",
            label: "",
            description: "",
            defaultMode: "on" as const,
        },
        {
            name: "change",
            label: "",
            description: "",
            defaultMode: "ask" as const,
        },
    ],
};

describe("modeOf", () => {
    it("gives a connector nobody chose only to a profile that includes all", () => {
        expect(modeOf({ includeAll: true, connectors: {} }, git, "read")).toBe(
            "on",
        );
        expect(modeOf({ includeAll: false, connectors: {} }, git, "read")).toBe(
            "off",
        );
    });

    it("lets the profile's choice win over the default", () => {
        const profile = {
            includeAll: true,
            connectors: {
                "cli-git": { enabled: true, tools: { change: "off" as const } },
            },
        };
        expect(modeOf(profile, git, "change")).toBe("off");
        expect(modeOf(profile, git, "read")).toBe("on");
    });

    it("turns every tool off with its connector", () => {
        const profile = {
            includeAll: true,
            connectors: {
                "cli-git": { enabled: false, tools: { read: "on" as const } },
            },
        };
        expect(modeOf(profile, git, "read")).toBe("off");
    });

    it("refuses a tool the connector doesn't have", () => {
        expect(modeOf({ includeAll: true, connectors: {} }, git, "x")).toBe(
            "off",
        );
    });
});

it("hasSkill follows the profile, then includeAll", () => {
    expect(hasSkill({ includeAll: true, skills: { a: false } }, "a")).toBe(
        false,
    );
    expect(hasSkill({ includeAll: true, skills: {} }, "a")).toBe(true);
    expect(hasSkill({ includeAll: false, skills: {} }, "a")).toBe(false);
});

it("terminalMayRun never widens what a CLI is granted", () => {
    expect(terminalMayRun("ask", ["on", "ask"])).toBe(true);
    expect(terminalMayRun("on", ["on", "ask"])).toBe(false);
    expect(terminalMayRun("on", ["on", "on"])).toBe(true);
    expect(terminalMayRun("ask", ["on", "off"])).toBe(false);
    expect(terminalMayRun("off", ["on"])).toBe(false);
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
