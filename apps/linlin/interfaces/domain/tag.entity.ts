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

/** A tag with how much it is used: setups count only those the viewer can read. */
export type TagWithUsage = Tag & {
    setupCount: number;
    ingredientCount: number;
};

/** `undefined` keeps a field; `categoryName: null` removes the category. */
export type TagUpdate = Partial<Tag>;
