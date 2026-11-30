import { Entity, Mutable } from "@monsieurtis/core";

export type TagMatch = "any" | "all";
export type SetupScope = "all" | "root" | "nested";

export interface SetupView extends Entity {
    /** Kratos identity ID — saved views are personal. */
    ownerId: string;
    name: string;
    query: string | null;
    tagNames: string[];
    match: TagMatch;
    scope: SetupScope;
}

export interface SetupViewFilters {
    ownerId: string;
}

export type SetupViewCreate = Mutable<SetupView>;
