import { tagsQueryOptions } from "@/api/setups";
import type {
    TagBranch,
    TagNode,
} from "@monsieurtis/linlin-interfaces/domain/tag-tree";
import { TagTree } from "@monsieurtis/linlin-interfaces/domain/tag-tree";
import type {
    Tag,
    TagCatalog,
} from "@monsieurtis/linlin-interfaces/domain/tag.entity";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

export const EMPTY_CATALOG: TagCatalog = { tags: [], groups: [] };

/** A tag with how deep it sits, in depth-first (display) order. */
export interface FlatTag<T extends Tag = Tag> {
    tag: T;
    depth: number;
}

/** Depth-first walk of a branch: groups first, then ungrouped tags. */
export const flattenBranch = <T extends Tag>(
    branch: TagBranch<T>,
): FlatTag<T>[] => {
    const walk = (node: TagNode<T>): FlatTag<T>[] => [
        { tag: node.tag, depth: node.depth },
        ...flattenBranch(node.children),
    ];
    return [
        ...branch.groups.flatMap((entry) => entry.nodes.flatMap(walk)),
        ...branch.ungrouped.flatMap(walk),
    ];
};

/** "logpose › plat": the ancestors of a tag, top first. */
export const ancestorsLabel = (tree: TagTree, name: string): string =>
    tree
        .ancestorsOf(name)
        .reverse()
        .map((tag) => tag.name)
        .join(" › ");

/** "logpose › plat › viande (Protéine)": for titles and tooltips. */
export const pathTitle = (tree: TagTree, name: string): string => {
    const tag = tree.get(name);
    const group = tag && tree.groupOf(tag);
    const path = tree
        .pathOf(name)
        .map((step) => step.name)
        .join(" › ");
    return group ? `${path} (${group.name})` : path || name;
};

export const useTagTree = <T extends Tag>(catalog: TagCatalog<T>) =>
    useMemo(() => new TagTree(catalog), [catalog]);

/**
 * The whole vocabulary as a tree, for displays that only get a setup's own
 * tags. Empty (flat display) until loaded.
 */
export const useCatalogTree = () => {
    const { data } = useQuery(tagsQueryOptions("all"));
    return useTagTree(data ?? EMPTY_CATALOG);
};
