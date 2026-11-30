import {
    Tag,
    TagCreate,
} from "@monsieurtis/linlin-interfaces/domain/tag.entity";

export interface TagRepository {
    /**
     * Tags used by at least one setup readable in `visibleTo`'s scope (public
     * setups plus that user's own; `null` = public only).
     */
    getUsed(scope: { visibleTo: string | null }): Promise<Tag[]>;
    /** Every tag, used or not. */
    getAll(): Promise<Tag[]>;
    findByName(name: string): Promise<Tag | null>;
    /** Creates the tag, and its category if it is new. */
    create(tag: TagCreate): Promise<Tag>;
}
