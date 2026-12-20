import type {
    SetupBlockWithSubSetup,
    SetupWithIngredientsAndBlocks,
} from "@monsieurtis/linlin-interfaces/domain/setup.entity";

/**
 * How a setup's write-up is laid out with all its sub-recipes, at any depth.
 *
 * `before` maps each of the setup's sub-recipe blocks to the sub-recipes to
 * write out right before it: its own sub-recipes (depth first, each before
 * the ones that use it), then itself. A sub-recipe used in several places
 * is written out once, the first time it comes up; blocks pointing at one
 * already written out get an empty list.
 *
 * `all` is every sub-recipe written out, each once: what the durations add
 * up. Sub-recipes missing from `descendants` (unreadable) are left out, and
 * so is whatever is only reachable through them.
 */
export const layOutSubRecipes = (
    blocks: SetupBlockWithSubSetup[],
    descendants: SetupWithIngredientsAndBlocks[],
): {
    before: Map<string, SetupWithIngredientsAndBlocks[]>;
    all: SetupWithIngredientsAndBlocks[];
} => {
    const byId = new Map(descendants.map((setup) => [setup.id, setup]));
    const placed = new Set<string>();
    const all: SetupWithIngredientsAndBlocks[] = [];

    const place = (id: string): SetupWithIngredientsAndBlocks[] => {
        const setup = byId.get(id);
        if (!setup || placed.has(id)) return [];
        placed.add(id);
        const out = setup.blocks.flatMap((block) =>
            block.kind === "setup" ? place(block.subSetupId) : [],
        );
        out.push(setup);
        all.push(setup);
        return out;
    };

    const before = new Map<string, SetupWithIngredientsAndBlocks[]>();
    for (const block of blocks) {
        if (block.kind === "setup") {
            before.set(block.id, place(block.subSetupId));
        }
    }
    return { before, all };
};
