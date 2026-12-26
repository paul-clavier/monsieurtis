import type {
    ImportIssue,
    ImportReport,
} from "@/domain/import-run/import-run.repository";
import {
    PLAYER_REPOSITORY,
    RANKING_REPOSITORY,
} from "@/domain/injection-tokens";
import { newPlayerIssues } from "@/domain/player/player-directory";
import type { PlayerRepository } from "@/domain/player/player.repository";
import type { RankingRepository } from "@/domain/ranking/ranking.repository";
import { RecentSource } from "@/domain/source/recent-source.service";
import { rankingFiles, weeklyRankingFiles } from "@/domain/source/source-file";
import { SourceReader } from "@/domain/source/source-reader.service";
import { playerNamesOf } from "@/domain/tournament/scoreboard.adapter";
import { toInt } from "@/utils/csv";
import { nextMonday, parseCompactDate } from "@/utils/date";
import type { RankingSnapshot } from "@monsieurtis/hawkeye-interfaces/domain/ranking.entity";
import { Inject, Injectable } from "@nestjs/common";
import type { UseCase } from "../use-case";
import type { SeasonsPort } from "./fetch-sources.use-case";

/** The part we read of a ranking of ESPN. */
interface WeeklyRanking {
    /** A few days before the Monday it is for. */
    lastUpdated?: string;
    ranks?: { current: number; points: number; athlete: { $ref: string } }[];
}

@Injectable()
export class ImportRankingsUseCase implements UseCase<
    SeasonsPort,
    ImportReport
> {
    constructor(
        private readonly reader: SourceReader,
        private readonly recent: RecentSource,
        @Inject(PLAYER_REPOSITORY) private readonly players: PlayerRepository,
        @Inject(RANKING_REPOSITORY)
        private readonly rankings: RankingRepository,
    ) {}

    async execute({ from, to, today }: SeasonsPort): Promise<ImportReport> {
        const known = await this.players.findIds();
        const unknown = new Set<number>();
        let rowsRead = 0;
        let rowsLoaded = 0;
        let lastDate = "";
        for (const file of rankingFiles) {
            const rows = await this.reader.read(file);
            const snapshots = new Map<string, RankingSnapshot>();
            for (const row of rows) {
                const date = parseCompactDate(row.ranking_date);
                const rank = toInt(row.rank);
                const playerId = Number(row.player);
                if (!date || rank === null) continue;
                if (date > lastDate) lastDate = date;
                const year = Number(date.slice(0, 4));
                if (year < from || year > to) continue;
                if (!known.has(playerId)) {
                    unknown.add(playerId);
                    continue;
                }
                snapshots.set(`${date} ${playerId}`, {
                    date,
                    playerId,
                    rank,
                    points: toInt(row.points),
                });
            }
            await this.rankings.saveMany([...snapshots.values()]);
            rowsRead += rows.length;
            rowsLoaded += snapshots.size;
        }
        const issues: ImportIssue[] = [...unknown].map((id) => ({
            kind: "unknown-player",
            key: String(id),
        }));
        for (let season = from; season <= to; season++) {
            const recent = await this.readRecent(
                season,
                today,
                lastDate,
                issues,
            );
            await this.rankings.saveMany(recent);
            rowsRead += recent.length;
            rowsLoaded += recent.length;
        }
        return { rowsRead, rowsLoaded, issues };
    }

    /** The first 150 of each week after the archive. */
    private async readRecent(
        season: number,
        today: string,
        after: string,
        issues: ImportIssue[],
    ): Promise<RankingSnapshot[]> {
        const recent = await this.recent.read(season, today);
        if (!recent) return [];
        // A new one may be ranked before their matches are loaded.
        await this.players.saveMany(recent.directory.newPlayers);
        issues.push(...newPlayerIssues(recent.directory));
        const names = playerNamesOf(recent.scoreboards);
        const snapshots = new Map<string, RankingSnapshot>();
        for (const file of weeklyRankingFiles(season, today)) {
            const week = await this.reader.readJson<WeeklyRanking>(file);
            if (!week?.lastUpdated || !week.ranks?.length) continue;
            const date = nextMonday(week.lastUpdated.slice(0, 10));
            if (date <= after) continue;
            for (const { current: rank, points, athlete } of week.ranks) {
                const espnId = /athletes\/(\d+)/.exec(athlete.$ref)?.[1] ?? "";
                const name = names.get(espnId);
                const playerId = name
                    ? recent.directory.byRecentName(name)
                    : null;
                if (playerId === null) {
                    const key = `${date} ${rank}`;
                    const detail = name ?? `ESPN ${espnId}`;
                    issues.push({ kind: "unknown-ranked-player", key, detail });
                    continue;
                }
                const snapshot = { date, playerId, rank, points };
                snapshots.set(`${date} ${playerId}`, snapshot);
            }
        }
        return [...snapshots.values()];
    }
}
