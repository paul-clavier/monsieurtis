import {
    Tag,
    TagCreate,
    TagUpdate,
    TagWithUsage,
} from "@monsieurtis/linlin-interfaces/domain/tag.entity";

export interface TagRepository {
    /**
     * Tags used by at least one setup readable in `visibleTo`'s scope (public
     * setups plus that user's own; `null` = public only).
     */
    getUsed(scope: { visibleTo: string | null }): Promise<Tag[]>;
    /** Every tag, used or not. */
    getAll(): Promise<Tag[]>;
    /** Every tag with usage counts; setups counted within `visibleTo`'s scope. */
    getAllWithUsage(scope: {
        visibleTo: string | null;
    }): Promise<TagWithUsage[]>;
    findByName(name: string): Promise<Tag | null>;
    /** Creates the tag, and its category if it is new. */
    create(tag: TagCreate): Promise<Tag>;
    /**
     * Renames and/or recategorizes. A rename follows everywhere the tag is
     * used (setups, ingredients, saved views).
     */
    update(name: string, data: TagUpdate): Promise<Tag>;
    /** Deletes the tag and removes it from setups, ingredients, saved views. */
    delete(name: string): Promise<void>;
}
