import { z } from "zod";
import { SURFACES, TOURNAMENT_CATEGORIES } from "../domain/tournament.entity";
import { listOf } from "./list";

/** Query of `GET /palmares/:season`. */
export const PalmaresFilters = z.object({
    categories: listOf(TOURNAMENT_CATEGORIES),
    surfaces: listOf(SURFACES),
});
export type PalmaresFiltersDTO = z.infer<typeof PalmaresFilters>;
