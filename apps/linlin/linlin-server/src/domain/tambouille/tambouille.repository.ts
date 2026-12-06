import type { CommonRepository } from "@monsieurtis/core";
import {
    Tambouille,
    TambouilleCreate,
    TambouilleFilters,
    TambouilleRelations,
    TambouilleUpdate,
} from "@monsieurtis/linlin-interfaces/domain/tambouille.entity";

export type TambouilleRepository = CommonRepository<
    Tambouille,
    TambouilleFilters,
    TambouilleRelations,
    TambouilleCreate,
    TambouilleUpdate
>;
