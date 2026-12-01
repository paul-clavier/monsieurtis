/**
 * A tag. Tags nest without depth limit through `parentName`; `groupId` places
 * the tag in one of the groups laying out its parent's children.
 */
export interface Tag {
    name: string;
    parentName: string | null;
    groupId: string | null;
}

/**
 * A named section among the children of `parentName` (`null`: among the
 * top-level tags). Groups organise the display only: they are never put on
 * setups, and never appear in a tag's path.
 */
export interface TagGroup {
    id: string;
    name: string;
    parentName: string | null;
    /** Order among the groups of the same parent, from 0. */
    position: number;
}

/** The whole vocabulary: enough to build the tree (see `tag-tree.ts`). */
export interface TagCatalog<T extends Tag = Tag> {
    tags: T[];
    groups: TagGroup[];
}

/** `used`: tags of at least one setup the viewer can read. `all`: every tag. */
export type TagScope = "used" | "all";

/**
 * The group is named rather than referenced: a name the parent has no group
 * for yet creates that group.
 */
export type TagCreate = Omit<Tag, "groupId"> & { groupName: string | null };

/**
 * `undefined` keeps a field. `parentName: null` moves the tag to the top
 * level, `groupName: null` takes it out of its group. Moving the tag without
 * naming a group takes it out of its group too.
 */
export type TagUpdate = Partial<TagCreate>;

/**
 * A tag with how much it is used, counting the tags below it: setups count
 * only those the viewer can read.
 */
export type TagWithUsage = Tag & {
    setupCount: number;
    ingredientCount: number;
};

export type TagGroupUpdate = Partial<Pick<TagGroup, "name" | "position">>;
