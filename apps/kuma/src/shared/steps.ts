import type { Block, Item } from "./conversation";

export type Step = Exclude<Block, { type: "text" }>;

type Said = Extract<Item, { type: "assistant" }>;

/** A conversation as it is shown: what the agent did between two texts is one. */
export type Entry =
    | { type: "item"; id: string; item: Exclude<Item, Said> }
    | { type: "text"; id: string; text: string }
    /** Under its answer. */
    | { type: "model"; id: string; model: string }
    | { type: "steps"; id: string; steps: Step[] }
    | { type: "error"; id: string; error: string };

export const entriesOf = (items: Item[]): Entry[] => {
    const entries: Entry[] = [];
    const add = (entry: Entry) => entries.push(entry);
    for (const item of items) {
        if (item.type !== "assistant") {
            add({ type: "item", id: item.id, item });
            continue;
        }
        const blocks = item.blocks.filter(
            (b) => b.type === "tool" || b.text.trim() !== "",
        );
        blocks.forEach((block, i) => {
            const id = `${item.id}-${i}`;
            if (block.type === "text")
                return add({ type: "text", id, text: block.text });
            const last = entries.at(-1);
            if (last?.type === "steps") last.steps.push(block);
            else add({ type: "steps", id, steps: [block] });
        });
        if (item.model && blocks.at(-1)?.type === "text")
            add({ type: "model", id: `${item.id}-model`, model: item.model });
        if (item.error)
            add({ type: "error", id: `${item.id}-error`, error: item.error });
    }
    return entries;
};
