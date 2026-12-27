import {
    CATEGORY_LABELS,
    formatDate,
    formatPoints,
    nameOf,
    surfaceLabel,
} from "./format";
import type { PalmaresTournamentWithFinal } from "./palmares.entity";

/** What search engines and shared links show of a page. */
export interface PageMeta {
    title: string;
    description: string;
    /** Without a query: the filters of a page don't make another one. */
    path: string;
}

const titled = (title: string) => `${title} | Hawkeye`;

export const RANKINGS_META: PageMeta = {
    title: titled("Live ATP rankings, and where the points come from"),
    description:
        "The live ATP ranking of men's tennis, updated every day, with the points of each player by tournament, surface and level. Or the points won between any two dates since 2000.",
    path: "/rankings",
};

export const PALMARES_META: PageMeta = {
    title: titled("ATP palmares: every tournament winner since 2000"),
    description:
        "Who won each ATP tournament since 2000, against whom, with which score and for how many points. With the full draw and every result.",
    path: "/palmares",
};

export const RECORDS_META: PageMeta = {
    title: titled("ATP tennis records since 2000"),
    description:
        "The records of men's tennis since 2000, with the ten best of each: titles, wins, streaks, aces, longest matches, youngest winners, weeks as number 1.",
    path: "/records",
};

export const EXPLORE_META: PageMeta = {
    title: titled("Explore ATP tennis data: matches, players, statistics"),
    description:
        "Matches, players, tournaments, rankings and serve statistics of men's tennis since 2000, as a spreadsheet to sort, filter, group and copy from.",
    path: "/explore",
};

export const AGENT_META: PageMeta = {
    title: titled("Ask an AI about ATP tennis statistics"),
    description:
        "Ask a question about players, matches or records in plain words. The agent queries the data of Hawkeye, and shows how it found the answer.",
    path: "/agent",
};

export const seasonMeta = (season: number): PageMeta => ({
    title: titled(`ATP ${season} season: every tournament, winner and final`),
    description: `All the ATP tournaments of ${season} by date: who won, against whom, the score of the final and the ranking points. With the full draw of each.`,
    path: `/palmares/${season}`,
});

/** "Adelaide 2", and the name that English speakers look for. */
export const tournamentName = ({
    name,
    label,
}: Pick<PalmaresTournamentWithFinal, "name" | "label">): string =>
    name === "Roland Garros"
        ? "Roland Garros (French Open)"
        : label
          ? `${name} ${label}`
          : name;

export function tournamentMeta(
    tournament: PalmaresTournamentWithFinal,
): PageMeta {
    const { season, slug, final } = tournament;
    const name = `${tournamentName(tournament)} ${season}`;
    return {
        title: titled(`${name}: draw, results and points`),
        description: [
            final && describeFinal(final),
            `Full draw of ${name}, with every score and the ATP points of each round.`,
            describeTournament(tournament),
        ]
            .filter(Boolean)
            .join(" "),
        path: `/palmares/${season}/${slug}`,
    };
}

export function describeFinal({
    winner,
    loser,
    score,
}: NonNullable<PalmaresTournamentWithFinal["final"]>): string {
    const points =
        winner.points === null
            ? ""
            : `, and won ${formatPoints(winner.points)} ATP points`;
    return `${nameOf(winner)} beat ${nameOf(loser)}${score ? ` ${score}` : ""} in the final${points}.`;
}

/** "Grand Slam on grass in London, from 1 Jul 2019." */
export function describeTournament({
    category,
    surface,
    city,
    startsOn,
}: PalmaresTournamentWithFinal): string {
    const on = surface ? ` on ${surfaceName(surface)}` : "";
    const where = city ? ` in ${city}` : "";
    return `${CATEGORY_LABELS[category]}${on}${where}, from ${formatDate(startsOn)}.`;
}

const surfaceName = (
    surface: NonNullable<PalmaresTournamentWithFinal["surface"]>,
) =>
    surface === "CARPET"
        ? "carpet"
        : surface === "HARD"
          ? "hard court"
          : surfaceLabel(surface).toLowerCase();
