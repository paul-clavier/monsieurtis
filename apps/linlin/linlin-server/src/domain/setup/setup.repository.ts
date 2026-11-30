import type { CommonRepository } from "@monsieurtis/core";
import {
    Setup,
    SetupCreate,
    SetupFilters,
    SetupRelations,
    SetupUpdate,
} from "@monsieurtis/linlin-interfaces/domain/setup.entity";

export interface SetupWriteOptions {
    /**
     * Existing setups to flip to public in the same transaction as the write
     * (the "make all sub-setups public" path).
     */
    alsoPublish?: string[];
}

export interface SetupRepository extends CommonRepository<
    Setup,
    SetupFilters,
    SetupRelations,
    SetupCreate,
    SetupUpdate
> {
    create(data: SetupCreate, options?: SetupWriteOptions): Promise<string>;
    update(
        id: string,
        data: SetupUpdate,
        options?: SetupWriteOptions,
    ): Promise<string>;
    /** Every setup reachable through sub-setup edges, roots excluded. */
    findDescendants(rootIds: string[]): Promise<Setup[]>;
    /** Moves every setup of `fromOwnerId` to `toOwnerId`; returns the count. */
    reassignOwner(fromOwnerId: string, toOwnerId: string): Promise<number>;
}
