import {
    Tag,
    TagGroup,
    TagGroupUpdate,
    TagWithUsage,
} from "@monsieurtis/linlin-interfaces/domain/tag.entity";

/** The tag data as stored: `groupName` resolved, `undefined` = unchanged. */
export interface TagWrite {
    name?: string;
    parentName?: string | null;
    /** Created under the tag's parent when missing; `null` = no group. */
    groupName?: string | null;
}

export interface TagRepository {
    /**
     * Tags put directly on at least one setup readable in `visibleTo`'s
     * scope (public setups plus that user's own; `null` = public only).
     */
    getUsed(scope: { visibleTo: string | null }): Promise<Tag[]>;
    /** Every tag, used or not. */
    getAll(): Promise<Tag[]>;
    getGroups(): Promise<TagGroup[]>;
    /**
     * Every tag with usage counts, each counting the setups and ingredients
     * tagged with it or any tag below it; setups within `visibleTo`'s scope.
     */
    getAllWithUsage(scope: {
        visibleTo: string | null;
    }): Promise<TagWithUsage[]>;
    findByName(name: string): Promise<Tag | null>;
    findGroup(id: string): Promise<TagGroup | null>;
    create(tag: Required<TagWrite> & { name: string }): Promise<Tag>;
    /**
     * Renames, moves and/or regroups. A rename follows everywhere the tag is
     * used (children, groups, setups, ingredients, saved views). Groups left
     * empty are deleted.
     */
    update(name: string, data: TagWrite): Promise<Tag>;
    /**
     * Deletes the tag and removes it from setups, ingredients, saved views.
     * Its children move up to its parent, out of any group.
     */
    delete(name: string): Promise<void>;
    updateGroup(id: string, data: TagGroupUpdate): Promise<TagGroup>;
}
