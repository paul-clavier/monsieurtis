import { Tag } from "@monsieurtis/linlin-interfaces/domain/tag.entity";

export interface TagRepository {
    /**
     * Tags used by at least one setup readable in `visibleTo`'s scope (public
     * setups plus that user's own; `null` = public only).
     */
    getAll(scope: { visibleTo: string | null }): Promise<Tag[]>;
}
