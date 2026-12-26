import type {
    ImportIssue,
    ImportReport,
} from "@/domain/import-run/import-run.repository";
import {
    PLAYER_REPOSITORY,
    TOURNAMENT_CATALOG_REPOSITORY,
    TOURNAMENT_REPOSITORY,
} from "@/domain/injection-tokens";
import { newPlayerIssues } from "@/domain/player/player-directory";
import type { PlayerRepository } from "@/domain/player/player.repository";
import { RecentSource } from "@/domain/source/recent-source.service";
import { matchFiles } from "@/domain/source/source-file";
import { SourceReader } from "@/domain/source/source-reader.service";
import { addCalendar } from "@/domain/tournament/challenger-calendar";
import { buildDraws } from "@/domain/tournament/draw.builder";
import {
    mergeTournaments,
    toArchiveRows,
} from "@/domain/tournament/recent-matches.adapter";
import { toQualifyingRows } from "@/domain/tournament/scoreboard.adapter";
import {
    TournamentCatalog,
    type TournamentCatalogRepository,
} from "@/domain/tournament/tournament-catalog";
import type { TournamentRepository } from "@/domain/tournament/tournament.repository";
import { Inject, Injectable } from "@nestjs/common";
import type { UseCase } from "../use-case";
import type { SeasonsPort } from "./fetch-sources.use-case";

/** Tournaments, entries, matches, sets and statistics, season by season. */
@Injectable()
export class ImportMatchesUseCase implements UseCase<
    SeasonsPort,
    ImportReport
> {
    constructor(
        private readonly reader: SourceReader,
        private readonly recent: RecentSource,
        @Inject(TOURNAMENT_CATALOG_REPOSITORY)
        private readonly catalogs: TournamentCatalogRepository,
        @Inject(PLAYER_REPOSITORY) private readonly players: PlayerRepository,
        @Inject(TOURNAMENT_REPOSITORY)
        private readonly tournaments: TournamentRepository,
    ) {}

    async execute({ from, to, today }: SeasonsPort): Promise<ImportReport> {
        const currentSeason = Number(today.slice(0, 4));
        const [aliases, facts] = await Promise.all([
            this.catalogs.findAliases(),
            this.catalogs.findFacts(),
        ]);
        const catalog = new TournamentCatalog(aliases, facts);
        const issues: ImportIssue[] = [];
        let rowsRead = 0;
        let rowsLoaded = 0;
        for (let season = from; season <= to; season++) {
            const files = await Promise.all(
                matchFiles(season, currentSeason).map((file) =>
                    this.reader.read(file),
                ),
            );
            const rows = await this.complete(
                files.flat(),
                season,
                today,
                issues,
            );
            const known = await this.players.findIds();
            const built = buildDraws(season, rows, catalog, (id) =>
                known.has(id),
            );
            await this.tournaments.saveSeason(season, built.draws);
            issues.push(...built.issues);
            rowsRead += rows.length;
            rowsLoaded += built.draws.reduce(
                (sum, draw) => sum + draw.matches.length,
                0,
            );
        }
        return { rowsRead, rowsLoaded, issues };
    }

    /** Adds what was played after the archive stopped. */
    private async complete(
        archive: Record<string, string>[],
        season: number,
        today: string,
        issues: ImportIssue[],
    ): Promise<Record<string, string>[]> {
        const recent = await this.recent.read(season, today);
        if (!recent) return archive;
        const { directory, matches, scoreboards, challengers } = recent;
        await this.players.saveMany(directory.newPlayers);
        issues.push(...newPlayerIssues(directory));
        const rows = mergeTournaments(
            archive,
            toArchiveRows(matches, season, directory),
        );
        const qualifying = toQualifyingRows(scoreboards, rows, directory);
        for (const key of qualifying.unknownPlayers) {
            issues.push({ kind: "unknown-espn-player", key });
        }
        return addCalendar([...rows, ...qualifying.rows], challengers);
    }
}
