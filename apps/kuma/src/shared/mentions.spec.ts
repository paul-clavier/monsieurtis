import { expect, it } from "vitest";
import { mentionOf, mentionsIn } from "./mentions";

const known = {
    connectors: [
        { id: "files", name: "Files" },
        { id: "a1", name: "Gmail" },
        { id: "a2", name: "Météo (work)" },
    ],
    skills: [{ name: "plan" }],
};

it("writes a connector's name in one word", () => {
    expect(known.connectors.map(mentionOf)).toEqual([
        "files",
        "gmail",
        "meteo-work",
    ]);
    expect(mentionOf({ id: "a3", name: "日本" })).toBe("a3");
});

it.each([
    ["@files tidy this", ["files"]],
    ["look at @Files, then (@gmail).", ["files", "a1"]],
    ["@meteo-work and @memory", ["a2", "memory"]],
    ["use /plan.", ["/plan"]],
    ["@files @files", ["files"]],
])("loads what %j names", (text, found) => {
    expect(mentionsIn(text, known)).toEqual(found);
});

it.each([
    "check my files and plan it",
    "write to me@gmail.com",
    "@gmail.com",
    "@gmailer @file",
    "open /plan/notes.md or ~/plan",
    "https://x.com/@files",
    "import @files/core",
])("loads nothing for %j", (text) => {
    expect(mentionsIn(text, known)).toEqual([]);
});
