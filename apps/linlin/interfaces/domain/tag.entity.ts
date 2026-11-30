export interface TagCategory {
    name: string;
}

export interface Tag {
    name: string;
    categoryName: string | null;
}

/** `used`: tags of at least one setup the viewer can read. `all`: every tag. */
export type TagScope = "used" | "all";

export type TagCreate = Tag;
