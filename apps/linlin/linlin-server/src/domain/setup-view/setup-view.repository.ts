import type { CommonRepository } from "@monsieurtis/core";
import {
    SetupView,
    SetupViewFilters,
} from "@monsieurtis/linlin-interfaces/domain/setup-view.entity";

export interface SetupViewRepository extends CommonRepository<
    SetupView,
    SetupViewFilters
> {
    /** Moves every view of `fromOwnerId` to `toOwnerId`; returns the count. */
    reassignOwner(fromOwnerId: string, toOwnerId: string): Promise<number>;
}
