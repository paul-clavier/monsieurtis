import { SITE_URL } from "@/app.constants";
import { nameOf } from "@monsieurtis/hawkeye-interfaces/domain/format";
import {
    tournamentMeta,
    tournamentName,
} from "@monsieurtis/hawkeye-interfaces/domain/page-meta";
import type { PalmaresTournamentWithFinal } from "@monsieurtis/hawkeye-interfaces/domain/palmares.entity";

// The words of schema.org, that search engines understand.

const CONTEXT = "https://schema.org";

export function tournamentData(tournament: PalmaresTournamentWithFinal) {
    const { season, startsOn, city, final } = tournament;
    const { description, path } = tournamentMeta(tournament);
    return {
        "@context": CONTEXT,
        "@type": "SportsEvent",
        name: `${tournamentName(tournament)} ${season}`,
        description,
        url: `${SITE_URL}${path}`,
        sport: "Tennis",
        startDate: startsOn,
        ...(city && {
            location: { "@type": "Place", name: city, address: city },
        }),
        ...(final && {
            competitor: [final.winner, final.loser].map((player) => ({
                "@type": "Person",
                name: nameOf(player),
            })),
        }),
    };
}

export function breadcrumbData(tournament: PalmaresTournamentWithFinal) {
    const { season } = tournament;
    const steps = [
        ["Palmares", "/palmares"],
        [String(season), `/palmares/${season}`],
        [tournamentName(tournament), tournamentMeta(tournament).path],
    ];
    return {
        "@context": CONTEXT,
        "@type": "BreadcrumbList",
        itemListElement: steps.map(([name, path], i) => ({
            "@type": "ListItem",
            position: i + 1,
            name,
            item: `${SITE_URL}${path}`,
        })),
    };
}
