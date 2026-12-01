import type { Tag, TagCatalog, TagGroup } from "./tag.entity";

/** A tag in the tree, with the layout of its children. */
export interface TagNode<T extends Tag = Tag> {
    tag: T;
    /** 0 for a top-level tag. */
    depth: number;
    children: TagBranch<T>;
}

/** The children of a tag (or the top level), laid out by group. */
export interface TagBranch<T extends Tag = Tag> {
    groups: { group: TagGroup; nodes: TagNode<T>[] }[];
    ungrouped: TagNode<T>[];
}

const byName = <T extends Tag>(a: T, b: T) => a.name.localeCompare(b.name);
const byPosition = (a: TagGroup, b: TagGroup) =>
    a.position - b.position || a.name.localeCompare(b.name);

/**
 * Read-only view of the tag hierarchy, shared by server and client. Walks
 * are cycle-safe even though the database already forbids cycles.
 */
export class TagTree<T extends Tag = Tag> {
    private readonly tags = new Map<string, T>();
    private readonly groups = new Map<string, TagGroup>();
    private readonly children = new Map<string | null, T[]>();

    constructor({ tags, groups }: TagCatalog<T>) {
        for (const group of groups) this.groups.set(group.id, group);
        for (const tag of tags) this.tags.set(tag.name, tag);
        for (const tag of [...tags].sort(byName)) {
            // A parent outside the catalog (filtered out) makes a root.
            const parent =
                tag.parentName !== null && this.tags.has(tag.parentName)
                    ? tag.parentName
                    : null;
            this.children.set(parent, [
                ...(this.children.get(parent) ?? []),
                tag,
            ]);
        }
    }

    get(name: string): T | undefined {
        return this.tags.get(name);
    }

    all(): T[] {
        return [...this.tags.values()];
    }

    childrenOf(name: string | null): T[] {
        return this.children.get(name) ?? [];
    }

    groupOf(tag: Tag): TagGroup | undefined {
        return tag.groupId === null ? undefined : this.groups.get(tag.groupId);
    }

    /** Groups laying out the children of `parentName`, in display order. */
    groupsOf(parentName: string | null): TagGroup[] {
        return [...this.groups.values()]
            .filter((group) => group.parentName === parentName)
            .sort(byPosition);
    }

    /** Ancestors of `name`, nearest first. */
    ancestorsOf(name: string): T[] {
        const ancestors: T[] = [];
        const seen = new Set([name]);
        let parentName = this.tags.get(name)?.parentName ?? null;
        while (parentName !== null && !seen.has(parentName)) {
            const parent = this.tags.get(parentName);
            if (!parent) break;
            ancestors.push(parent);
            seen.add(parentName);
            parentName = parent.parentName;
        }
        return ancestors;
    }

    /** From the top-level ancestor down to the tag itself. */
    pathOf(name: string): T[] {
        const tag = this.tags.get(name);
        return [...this.ancestorsOf(name).reverse(), ...(tag ? [tag] : [])];
    }

    /** Every tag below `name`, not including it. */
    descendantsOf(name: string): T[] {
        const found: T[] = [];
        const seen = new Set([name]);
        const queue = [...this.childrenOf(name)];
        while (queue.length > 0) {
            const tag = queue.shift()!;
            if (seen.has(tag.name)) continue;
            seen.add(tag.name);
            found.push(tag);
            queue.push(...this.childrenOf(tag.name));
        }
        return found;
    }

    /** `name` and every tag below it: what a filter on `name` matches. */
    subtreeOf(name: string): string[] {
        return [name, ...this.descendantsOf(name).map((tag) => tag.name)];
    }

    /** Levels below `name` (0 for a tag without children). */
    heightOf(name: string): number {
        const heights = this.childrenOf(name).map(
            (child) => this.heightOf(child.name) + 1,
        );
        return Math.max(0, ...heights);
    }

    /** `names` plus all their ancestors, without duplicates. */
    withAncestors(names: string[]): string[] {
        const result = new Set<string>();
        for (const name of names) {
            result.add(name);
            for (const ancestor of this.ancestorsOf(name)) {
                result.add(ancestor.name);
            }
        }
        return [...result];
    }

    /**
     * Ancestors that `names` bring along, each with the picked tags implying
     * it. A picked tag that is also implied is reported too.
     */
    impliedBy(names: string[]): Map<string, string[]> {
        const implied = new Map<string, string[]>();
        for (const name of names) {
            for (const ancestor of this.ancestorsOf(name)) {
                implied.set(ancestor.name, [
                    ...(implied.get(ancestor.name) ?? []),
                    name,
                ]);
            }
        }
        return implied;
    }

    /** `names` without those that are an ancestor of another one. */
    deepest(names: string[]): string[] {
        const implied = this.impliedBy(names);
        return [...new Set(names)].filter((name) => !implied.has(name));
    }

    /** Whether putting `name` under `parentName` would make a cycle. */
    wouldCycle(name: string, parentName: string | null): boolean {
        if (parentName === null) return false;
        if (parentName === name) return true;
        return this.ancestorsOf(parentName).some(
            (ancestor) => ancestor.name === name,
        );
    }

    /** The children of `parentName` (`null`: the top level), as a tree. */
    branch(parentName: string | null = null, depth = 0): TagBranch<T> {
        return this.buildBranch(parentName, depth, new Set());
    }

    private buildBranch(
        parentName: string | null,
        depth: number,
        seen: Set<string>,
    ): TagBranch<T> {
        const toNode = (tag: T): TagNode<T> => ({
            tag,
            depth,
            children: seen.has(tag.name)
                ? { groups: [], ungrouped: [] }
                : this.buildBranch(
                      tag.name,
                      depth + 1,
                      new Set([...seen, tag.name]),
                  ),
        });
        const tags = this.childrenOf(parentName);
        const groups = this.groupsOf(parentName)
            .map((group) => ({
                group,
                nodes: tags
                    .filter((tag) => tag.groupId === group.id)
                    .map(toNode),
            }))
            .filter((entry) => entry.nodes.length > 0);
        const grouped = new Set(groups.map((entry) => entry.group.id));
        return {
            groups,
            ungrouped: tags
                .filter(
                    (tag) => tag.groupId === null || !grouped.has(tag.groupId),
                )
                .map(toNode),
        };
    }
}
