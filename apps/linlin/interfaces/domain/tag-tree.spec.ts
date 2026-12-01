import { describe, expect, it } from "vitest";
import { TagTree } from "./tag-tree";
import type { Tag, TagGroup } from "./tag.entity";

const tag = (
    name: string,
    parentName: string | null = null,
    groupId: string | null = null,
): Tag => ({ name, parentName, groupId });

const group = (
    id: string,
    name: string,
    parentName: string | null,
    position = 0,
): TagGroup => ({ id, name, parentName, position });

const tree = new TagTree({
    tags: [
        tag("logpose"),
        tag("plat", "logpose", "service"),
        tag("dessert", "logpose", "service"),
        tag("hiver", "logpose", "saison"),
        tag("viande", "plat", "proteine"),
        tag("loose", "logpose"),
        tag("noel"),
    ],
    groups: [
        group("saison", "Saison", "logpose", 1),
        group("service", "Service", "logpose", 0),
        group("proteine", "Protéine", "plat"),
    ],
});

describe("TagTree", () => {
    it("walks ancestors nearest first and builds paths from the top", () => {
        expect(tree.ancestorsOf("viande").map((t) => t.name)).toEqual([
            "plat",
            "logpose",
        ]);
        expect(tree.pathOf("viande").map((t) => t.name)).toEqual([
            "logpose",
            "plat",
            "viande",
        ]);
        expect(tree.ancestorsOf("noel")).toEqual([]);
    });

    it("expands a tag to its subtree", () => {
        expect(tree.subtreeOf("logpose").sort()).toEqual(
            ["dessert", "hiver", "logpose", "loose", "plat", "viande"].sort(),
        );
        expect(tree.subtreeOf("hiver")).toEqual(["hiver"]);
        expect(tree.heightOf("logpose")).toBe(2);
    });

    it("adds ancestors and keeps only the deepest picks", () => {
        expect(tree.withAncestors(["viande", "hiver"]).sort()).toEqual(
            ["hiver", "logpose", "plat", "viande"].sort(),
        );
        expect(tree.deepest(["logpose", "plat", "viande", "noel"])).toEqual([
            "viande",
            "noel",
        ]);
        expect(tree.impliedBy(["viande", "hiver"]).get("logpose")).toEqual([
            "viande",
            "hiver",
        ]);
    });

    it("detects cycles", () => {
        expect(tree.wouldCycle("logpose", "viande")).toBe(true);
        expect(tree.wouldCycle("logpose", "logpose")).toBe(true);
        expect(tree.wouldCycle("viande", "hiver")).toBe(false);
        expect(tree.wouldCycle("plat", null)).toBe(false);
    });

    it("lays out branches by group position, then ungrouped", () => {
        const top = tree.branch();
        expect(top.ungrouped.map((node) => node.tag.name)).toEqual([
            "logpose",
            "noel",
        ]);
        const logpose = top.ungrouped[0]!.children;
        expect(logpose.groups.map((entry) => entry.group.name)).toEqual([
            "Service",
            "Saison",
        ]);
        expect(logpose.groups[0]!.nodes.map((node) => node.tag.name)).toEqual([
            "dessert",
            "plat",
        ]);
        expect(logpose.ungrouped.map((node) => node.tag.name)).toEqual([
            "loose",
        ]);
        const plat = logpose.groups[0]!.nodes[1]!;
        expect(plat.depth).toBe(1);
        expect(plat.children.groups[0]!.nodes[0]!.depth).toBe(2);
    });

    it("treats a tag whose parent is not in the catalog as top-level", () => {
        const partial = new TagTree({
            tags: [tag("viande", "plat")],
            groups: [],
        });
        expect(partial.childrenOf(null).map((t) => t.name)).toEqual(["viande"]);
    });
});
