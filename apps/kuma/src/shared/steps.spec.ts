import { expect, it } from "vitest";
import type { Item } from "./conversation";
import { entriesOf } from "./steps";

const tool = (id: string) => ({
    type: "tool" as const,
    id,
    name: "read",
    args: {},
    status: "done" as const,
    output: "",
});
const said = (id: string, blocks: unknown[], model = "m"): Item =>
    ({ type: "assistant", id, blocks, model }) as unknown as Item;

it("makes one line of what is done between two texts", () => {
    const entries = entriesOf([
        { type: "user", id: "u", text: "Go" },
        said("a", [{ type: "text", text: "I look" }, tool("1")]),
        said("b", [{ type: "thinking", text: "Hm" }, tool("2"), tool("3")]),
        said("c", [{ type: "text", text: "Done" }]),
    ]);
    expect(entries.map((e) => e.type)).toEqual([
        "item",
        "text",
        "steps",
        "text",
        "model",
    ]);
    expect(entries[2]).toMatchObject({ steps: { length: 4 } });
});

it("doesn't join the steps of two requests", () => {
    const entries = entriesOf([
        said("a", [tool("1")]),
        { type: "user", id: "u", text: "Again" },
        said("b", [tool("2")]),
    ]);
    expect(entries.map((e) => e.type)).toEqual(["steps", "item", "steps"]);
});
