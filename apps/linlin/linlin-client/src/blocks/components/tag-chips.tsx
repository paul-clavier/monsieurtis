import { pathTitle, useCatalogTree } from "@/utils/tags";
import type { TagTree } from "@monsieurtis/linlin-interfaces/domain/tag-tree";
import type { Tag } from "@monsieurtis/linlin-interfaces/domain/tag.entity";
import { cn } from "@monsieurtis/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { ChevronRightIcon } from "lucide-react";
import type { ReactNode } from "react";

interface TagChipsProps {
    /** The tags put on the item; their parents are worked out. */
    tags: Tag[];
    /**
     * `compact` (cards): one chip per top-level tag holding the most specific
     * tags under it. `nested` (detail): the full nesting.
     */
    variant?: "compact" | "nested";
    /** Each tag links to the index filtered by it. */
    linked?: boolean;
    className?: string;
}

interface TagLabelProps {
    name: string;
    title: string;
    linked?: boolean;
    className: string;
    children?: ReactNode;
}

const TagLabel = ({
    name,
    title,
    linked,
    className,
    children,
}: TagLabelProps) =>
    linked ? (
        <Link
            to="/"
            search={{ tags: [name] }}
            className={className}
            title={title}
        >
            {children ?? name}
        </Link>
    ) : (
        <span className={className} title={title}>
            {children ?? name}
        </span>
    );

const topOf = (tree: TagTree, name: string) =>
    tree.pathOf(name)[0]?.name ?? name;

/** "logpose | › viande | hiver": a top-level tag and its deepest picks. */
const CompactChips = ({
    tree,
    names,
    linked,
}: {
    tree: TagTree;
    names: string[];
    linked?: boolean;
}) => {
    const byTop = new Map<string, string[]>();
    for (const name of tree.deepest(names)) {
        const top = topOf(tree, name);
        byTop.set(top, [...(byTop.get(top) ?? []), name]);
    }
    return [...byTop.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([top, picks]) => {
            const below = picks.filter((name) => name !== top);
            if (below.length === 0) {
                return (
                    <li key={top}>
                        <TagLabel
                            name={top}
                            title={pathTitle(tree, top)}
                            linked={linked}
                            className="tag-chip"
                        />
                    </li>
                );
            }
            return (
                <li key={top} className="tag-chip-compound">
                    <TagLabel
                        name={top}
                        title={pathTitle(tree, top)}
                        linked={linked}
                        className="tag-chip-segment tag-chip-parent"
                    />
                    {below.map((name) => (
                        <TagLabel
                            key={name}
                            name={name}
                            title={pathTitle(tree, name)}
                            linked={linked}
                            className="tag-chip-segment"
                        >
                            {/* "›": levels between the top tag and this one. */}
                            {tree.get(name)?.parentName !== top && (
                                <span className="tag-chip-skip">›</span>
                            )}
                            {name}
                        </TagLabel>
                    ))}
                </li>
            );
        });
};

interface NestedNodeProps {
    tree: TagTree;
    name: string;
    shown: Set<string>;
    linked?: boolean;
}

/** A tag, then its shown children: inline while there is one, else as lines. */
const NestedNode = ({ tree, name, shown, linked }: NestedNodeProps) => {
    const tag = tree.get(name);
    const group = tag && tree.groupOf(tag);
    const children = tree
        .childrenOf(name)
        .filter((child) => shown.has(child.name));
    return (
        <>
            <TagLabel
                name={name}
                title={pathTitle(tree, name)}
                linked={linked}
                className={cn(
                    "tag-chip",
                    children.length > 0 && "tag-chip-parent",
                )}
            />
            {group && <span className="tag-group-label">{group.name}</span>}
            {children.length === 1 && (
                <>
                    <ChevronRightIcon className="tag-nest-arrow" />
                    <NestedNode
                        tree={tree}
                        name={children[0]!.name}
                        shown={shown}
                        linked={linked}
                    />
                </>
            )}
            {children.length > 1 && (
                <ul className="tag-nest-children">
                    {children.map((child) => (
                        <li key={child.name} className="tag-nest-line">
                            <NestedNode
                                tree={tree}
                                name={child.name}
                                shown={shown}
                                linked={linked}
                            />
                        </li>
                    ))}
                </ul>
            )}
        </>
    );
};

/** Tags as small chips, showing how they nest. */
export const TagChips = ({
    tags,
    variant = "compact",
    linked,
    className,
}: TagChipsProps) => {
    const tree = useCatalogTree();
    const names = tags.map((tag) => tag.name);

    if (variant === "compact") {
        return (
            <ul className={cn("tag-chips", className)}>
                <CompactChips tree={tree} names={names} linked={linked} />
            </ul>
        );
    }

    const shown = new Set(tree.withAncestors(names));
    const tops = [...shown]
        .filter(
            (name) =>
                !tree.ancestorsOf(name).some((tag) => shown.has(tag.name)),
        )
        .sort((a, b) => a.localeCompare(b));
    return (
        <ul className={cn("tag-nest", className)}>
            {tops.map((name) => (
                <li key={name} className="tag-nest-line">
                    <NestedNode
                        tree={tree}
                        name={name}
                        shown={shown}
                        linked={linked}
                    />
                </li>
            ))}
        </ul>
    );
};
