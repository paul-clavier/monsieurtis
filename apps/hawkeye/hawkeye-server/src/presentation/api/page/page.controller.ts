import { SITE_URL } from "@/app.constants";
import { TournamentNotFoundError } from "@/domain/palmares/palmares.error";
import { FetchPalmaresAddressesUseCase } from "@/domain/use-cases/query/fetch-palmares-addresses.use-case";
import { FetchRankingUseCase } from "@/domain/use-cases/query/fetch-ranking.use-case";
import { FetchRecordsUseCase } from "@/domain/use-cases/query/fetch-records.use-case";
import { FetchSeasonPalmaresUseCase } from "@/domain/use-cases/query/fetch-season-palmares.use-case";
import { FetchSeasonsUseCase } from "@/domain/use-cases/query/fetch-seasons.use-case";
import { FetchTournamentDrawUseCase } from "@/domain/use-cases/query/fetch-tournament-draw.use-case";
import {
    AGENT_META,
    EXPLORE_META,
    type PageMeta,
    PALMARES_META,
    RANKINGS_META,
    RECORDS_META,
    seasonMeta,
    tournamentMeta,
} from "@monsieurtis/hawkeye-interfaces/domain/page-meta";
import { TOUR_CATEGORIES } from "@monsieurtis/hawkeye-interfaces/domain/palmares.entity";
import type { SitePage } from "@monsieurtis/hawkeye-interfaces/dto/page.dto";
import { Controller, Get, Header, Query } from "@nestjs/common";
import { CACHED_AT_EDGE } from "../cache";
import { type Html, toScriptJson } from "./html";
import { breadcrumbData, tournamentData } from "./json-ld";
import {
    rankingHtml,
    recordsHtml,
    seasonHtml,
    textHtml,
    tournamentHtml,
    withLayout,
} from "./page.html";

/** What each page says before its scripts run: see `SitePage`. */
@Controller()
export class PageController {
    constructor(
        private readonly fetchRanking: FetchRankingUseCase,
        private readonly fetchRecords: FetchRecordsUseCase,
        private readonly fetchSeasons: FetchSeasonsUseCase,
        private readonly fetchSeason: FetchSeasonPalmaresUseCase,
        private readonly fetchDraw: FetchTournamentDrawUseCase,
        private readonly fetchAddresses: FetchPalmaresAddressesUseCase,
    ) {}

    @Get("pages")
    @Header(...CACHED_AT_EDGE)
    async findPage(@Query("path") address = "/"): Promise<SitePage> {
        const path = address.replace(/(?<=.)\/$/, "");
        switch (path) {
            // The site sends `/` to the rankings.
            case "/":
            case "/rankings":
                return toPage(RANKINGS_META, await this.ranking());
            case "/records":
                return toPage(
                    RECORDS_META,
                    recordsHtml(await this.fetchRecords.execute()),
                );
            case "/explore":
                return toPage(
                    EXPLORE_META,
                    textHtml("Explore", EXPLORE_META.description),
                );
            case "/agent":
                return toPage(
                    AGENT_META,
                    textHtml("Agent", AGENT_META.description),
                );
            case "/palmares":
                return this.season(null);
        }
        const [, season, slug] =
            /^\/palmares\/(\d{4})(?:\/([a-z0-9-]+))?$/.exec(path) ?? [];
        if (!season) return NOT_FOUND;
        return slug
            ? this.tournament(Number(season), slug)
            : this.season(Number(season));
    }

    /** Out of `/api`: search engines look for it at the root. */
    @Get("sitemap.xml")
    @Header(...CACHED_AT_EDGE)
    @Header("Content-Type", "application/xml")
    async findSitemap(): Promise<string> {
        const [seasons, addresses] = await Promise.all([
            this.fetchSeasons.execute(),
            this.fetchAddresses.execute(),
        ]);
        const paths = [
            ...[
                RANKINGS_META,
                PALMARES_META,
                RECORDS_META,
                EXPLORE_META,
                AGENT_META,
            ].map(({ path }) => path),
            ...seasons.map((season) => seasonMeta(season).path),
            ...addresses.map(
                ({ season, slug }) => `/palmares/${season}/${slug}`,
            ),
        ];
        const urls = paths.map(
            (path) => `<url><loc>${SITE_URL}${path}</loc></url>`,
        );
        return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
    }

    private async ranking() {
        const ranking = await this.fetchRanking.execute({
            categories: [],
            surfaces: [],
            search: "",
            limit: 100,
            today: new Date().toISOString().slice(0, 10),
        });
        return rankingHtml(ranking);
    }

    /** Null: the last one, at an address of its own. */
    private async season(year: number | null): Promise<SitePage> {
        const seasons = await this.fetchSeasons.execute();
        const season = year ?? seasons[0];
        if (!season || !seasons.includes(season)) return NOT_FOUND;
        const tournaments = await this.fetchSeason.execute({
            season,
            categories: TOUR_CATEGORIES,
            surfaces: [],
        });
        return toPage(
            year ? seasonMeta(season) : PALMARES_META,
            seasonHtml(season, seasons, tournaments),
        );
    }

    private async tournament(season: number, slug: string): Promise<SitePage> {
        try {
            const tournament = await this.fetchDraw.execute({ season, slug });
            return toPage(
                tournamentMeta(tournament),
                tournamentHtml(tournament),
                [tournamentData(tournament), breadcrumbData(tournament)],
            );
        } catch (error) {
            if (error instanceof TournamentNotFoundError) return NOT_FOUND;
            throw error;
        }
    }
}

const NOT_FOUND: SitePage = {
    status: 404,
    title: "Page not found | Hawkeye",
    description: "Nothing is at this address.",
    url: SITE_URL,
    isIndexed: false,
    jsonLd: null,
    content: withLayout(
        textHtml("Page not found", "Nothing is at this address."),
    ).text,
};

const toPage = (
    { title, description, path }: PageMeta,
    content: Html,
    data: object[] = [],
): SitePage => ({
    status: 200,
    title,
    description,
    url: `${SITE_URL}${path}`,
    isIndexed: true,
    jsonLd: data.length > 0 ? toScriptJson(data) : null,
    content: withLayout(content).text,
});
