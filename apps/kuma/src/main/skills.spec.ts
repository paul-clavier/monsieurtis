import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { parseSkill, Skills } from "./skills";

it("reads the descriptions people write", () => {
    const describe_ = (header: string) =>
        parseSkill("x", `---\n${header}\n---\nBody`).description;
    expect(describe_("description: Plain: with a colon")).toBe(
        "Plain: with a colon",
    );
    expect(describe_('description: "Quoted \\"word\\""')).toBe('Quoted "word"');
    expect(describe_("description: >\n  On two\n  lines")).toBe("On two lines");
    expect(parseSkill("x", "No header").content).toBe("No header");
});

it("saves, renames and refuses names that leave the folder", () => {
    const skills = new Skills(mkdtempSync(join(tmpdir(), "kuma-")));
    const skill = { name: "review", description: 'A: "b"', content: "Do it" };
    skills.save(skill, null);
    skills.save({ ...skill, name: "weekly" }, "review");
    expect(skills.list()).toEqual([
        { name: "weekly", description: 'A: "b"', content: "Do it\n" },
    ]);
    expect(() => skills.save({ ...skill, name: "../x" }, null)).toThrow();
});

it("reads and writes tags", () => {
    const tags = (header: string) =>
        parseSkill("x", `---\ndescription: d\n${header}\n---\nBody`).tags;
    expect(tags("tags: [Writing, 'weekly', writing]")).toEqual([
        "writing",
        "weekly",
    ]);
    expect(tags("tags:\n  - one\n  - two-three")).toEqual(["one", "two-three"]);
    expect(tags("other: x")).toBeUndefined();
    const skills = new Skills(mkdtempSync(join(tmpdir(), "kuma-")));
    skills.save(
        { name: "a", description: "d", tags: ["B", "c"], content: "x" },
        null,
    );
    expect(skills.list()[0]!.tags).toEqual(["b", "c"]);
});
