import { toKey } from "@/utils/text";
import { TOUR_CATEGORIES } from "@monsieurtis/hawkeye-interfaces/domain/palmares.entity";
import type { TournamentCategory } from "@monsieurtis/hawkeye-interfaces/domain/tournament.entity";

export interface NamedTournament {
    id: number;
    season: number;
    name: string;
    label: string | null;
    category: TournamentCategory;
}

/** "Queen's" is "queens", and "Adelaide", "2" is "adelaide-2". */
export const toSlug = ({
    name,
    label,
}: Pick<NamedTournament, "name" | "label">): string =>
    toKey(`${name} ${label ?? ""}`.replace(/['’]/g, "")).replaceAll(" ", "-");

const isOfTour = ({ category }: NamedTournament) =>
    TOUR_CATEGORIES.includes(category);

/**
 * By id of tournament. Challengers and ITF events share names in a season: the
 * next ones get a number. The tour comes first, so its addresses only depend on
 * its names.
 */
export function slugsOf(tournaments: NamedTournament[]): Map<number, string> {
    const taken = new Set<string>();
    const slugs = new Map<number, string>();
    const inOrder = [
        ...tournaments.filter(isOfTour),
        ...tournaments.filter((tournament) => !isOfTour(tournament)),
    ];
    for (const tournament of inOrder) {
        const base = toSlug(tournament);
        let slug = base;
        const key = () => `${tournament.season}/${slug}`;
        for (let no = 2; taken.has(key()); no++) slug = `${base}-${no}`;
        taken.add(key());
        slugs.set(tournament.id, slug);
    }
    return slugs;
}
