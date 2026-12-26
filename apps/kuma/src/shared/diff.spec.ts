import { expect, it } from "vitest";
import { diffLines, diffOfCall } from "./diff";

it("says which lines went and came", () => {
    expect(diffLines("a\nb\nc", "a\nB\nc")).toEqual([" a", "-b", "+B", " c"]);
    expect(diffLines("same", "same")).toEqual(["@@"]);
    expect(diffLines("", "new\n")).toEqual(["+new"]);
});

it("leaves out what is far from a change", () => {
    const lines = Array.from({ length: 20 }, (_, i) => `l${i}`);
    const after = [...lines];
    after[10] = "changed";
    expect(diffLines(lines.join("\n"), after.join("\n"))).toEqual([
        "@@",
        " l7",
        " l8",
        " l9",
        "-l10",
        "+changed",
        " l11",
        " l12",
        " l13",
        "@@",
    ]);
});

it("reads the calls of the file tools", () => {
    expect(
        diffOfCall("edit", {
            edits: [
                { oldText: "a", newText: "b" },
                { oldText: "c", newText: "" },
            ],
        }),
    ).toBe("-a\n+b\n@@\n-c");
    expect(diffOfCall("edit", { oldText: "a", newText: "b" })).toBe("-a\n+b");
    // Still being written by the model.
    expect(diffOfCall("edit", { edits: [{ oldText: "a" }] })).toBeNull();
    expect(diffOfCall("bash", { command: "ls" })).toBeNull();
});
