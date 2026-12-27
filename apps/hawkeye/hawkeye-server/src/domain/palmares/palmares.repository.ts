import type { TournamentFilter } from "@/domain/ranking/ranking.repository";
import type {
    PalmaresTournamentWithDraw,
    PalmaresTournamentWithFinal,
} from "@monsieurtis/hawkeye-interfaces/domain/palmares.entity";
import type { TournamentCategory } from "@monsieurtis/hawkeye-interfaces/domain/tournament.entity";
import type { NamedTournament } from "./slug";

type WithoutSlug<T> = Omit<T, "slug">;

export interface PalmaresRepository {
    /** Those with a tournament, last first. */
    findSeasons: () => Promise<number[]>;
    /** Every tournament of some categories, in one season or in all of them. */
    findNames: (
        filter: { season: number } | { categories: TournamentCategory[] },
    ) => Promise<NamedTournament[]>;
    /** By date. */
    findSeason: (
        season: number,
        filter: TournamentFilter,
    ) => Promise<WithoutSlug<PalmaresTournamentWithFinal>[]>;
    findDraw: (
        id: number,
    ) => Promise<WithoutSlug<
        Omit<PalmaresTournamentWithDraw, "editions">
    > | null>;
    /** Of one name, last first. */
    findEditions: (
        name: string,
        categories: TournamentCategory[],
    ) => Promise<WithoutSlug<PalmaresTournamentWithFinal>[]>;
}
