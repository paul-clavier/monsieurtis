import type {
    ImportIssue,
    ImportReport,
} from "@/domain/import-run/import-run.repository";
import {
    POINT_REPOSITORY,
    TOURNAMENT_REPOSITORY,
} from "@/domain/injection-tokens";
import { isSamePlayer } from "@/domain/player/player-name";
import { parseChartedPoint } from "@/domain/point/charting.parser";
import {
    type MatchPoints,
    type SourceMatchPoints,
    toMatchPoints,
} from "@/domain/point/point.entity";
import type { PointRepository } from "@/domain/point/point.repository";
import { parseSlamPoint } from "@/domain/point/slam-point.parser";
import {
    chartingMatchesFile,
    chartingPointFiles,
    SLAM_NAMES,
    SLAM_POINT_SEASONS,
    slamPointFiles,
    SLAMS,
} from "@/domain/source/source-file";
import { SourceReader } from "@/domain/source/source-reader.service";
import type {
    MatchToFind,
    TournamentRepository,
} from "@/domain/tournament/tournament.repository";
import { toInt } from "@/utils/csv";
import { daysBetween, parseCompactDate } from "@/utils/date";
import { Inject, Injectable } from "@nestjs/common";
import type { UseCase } from "../use-case";
import type { SeasonsPort } from "./fetch-sources.use-case";

/** A tournament and its qualifying: 3 weeks, with a day before for time zones. */
const LONGEST_TOURNAMENT_DAYS = 21;
const EARLIEST_DAY = -8;

type Row = Record<string, string>;

/** Games and points, for the matches that have them. */
@Injectable()
export class ImportPointsUseCase implements UseCase<SeasonsPort, ImportReport> {
    constructor(
        private readonly reader: SourceReader,
        @Inject(TOURNAMENT_REPOSITORY)
        private readonly tournaments: TournamentRepository,
        @Inject(POINT_REPOSITORY) private readonly points: PointRepository,
    ) {}

    async execute({ from, to }: SeasonsPort): Promise<ImportReport> {
        const report: ImportReport = { rowsRead: 0, rowsLoaded: 0, issues: [] };
        const charted = await this.readCharting(from, to, report);
        for (let season = from; season <= to; season++) {
            const matches = await this.tournaments.findMatchesOfSeason(season);
            const found = new Map<number, MatchPoints>();
            // Charted matches last: they say more, so they win.
            for (const source of [
                ...(await this.readSlams(season, report)),
                ...(charted.get(season) ?? []),
            ]) {
                const points = this.place(source, matches, report.issues);
                if (!points) continue;
                const other = found.get(points.matchId);
                // Unless they have a hole, and the other doesn't.
                if (other?.hasAllPoints && !points.hasAllPoints) continue;
                found.set(points.matchId, points);
            }
            await this.points.saveSeason(season, [...found.values()]);
            for (const { points } of found.values()) {
                report.rowsLoaded += points.length;
            }
        }
        return report;
    }

    private place(
        source: SourceMatchPoints,
        matches: MatchToFind[],
        issues: ImportIssue[],
    ): MatchPoints | null {
        const { candidates, firstPlayer, secondPlayer, sourceId } = source;
        const found = matches.filter((match) => {
            if (candidates.kind === "tournament") {
                if (match.tournamentName !== candidates.name) return false;
            } else {
                const day = daysBetween(match.startsOn, candidates.date);
                if (day < EARLIEST_DAY || day > LONGEST_TOURNAMENT_DAYS) {
                    return false;
                }
            }
            return sideOf(match, firstPlayer, secondPlayer) !== null;
        });
        const best = closest(found, candidates);
        if (!best) {
            const kind = found.length > 1 ? "ambiguous-match" : "unknown-match";
            // The Slam files mix in the women's draw: those aren't issues.
            if (candidates.kind === "date" || found.length > 1) {
                issues.push({ kind, key: sourceId });
            }
            return null;
        }
        const isFirstTheWinner =
            sideOf(best, firstPlayer, secondPlayer) === "winner";
        const points = toMatchPoints(best.id, best, isFirstTheWinner, source);
        if (points.points.length === 0) return null;
        if (!points.hasAllPoints) {
            issues.push({ kind: "points-with-holes", key: sourceId });
        }
        return points;
    }

    private async readSlams(
        season: number,
        report: ImportReport,
    ): Promise<SourceMatchPoints[]> {
        const { first, last } = SLAM_POINT_SEASONS;
        if (season < first || season > last) return [];
        const all: SourceMatchPoints[] = [];
        for (const slam of SLAMS) {
            const files = slamPointFiles(season, slam);
            const [matches, points] = await Promise.all([
                this.reader.read(files.matches),
                this.reader.read(files.points),
            ]);
            report.rowsRead += points.length;
            const pointsOf = Map.groupBy(points, (row) => row.match_id!);
            for (const match of matches) {
                all.push({
                    source: "SLAM_POINT_BY_POINT",
                    sourceId: match.match_id!,
                    firstPlayer: match.player1!,
                    secondPlayer: match.player2!,
                    candidates: {
                        kind: "tournament",
                        season,
                        name: SLAM_NAMES[slam],
                    },
                    points: (pointsOf.get(match.match_id!) ?? [])
                        .map(parseSlamPoint)
                        .filter((point) => point !== null),
                });
            }
        }
        return all;
    }

    private async readCharting(
        from: number,
        to: number,
        report: ImportReport,
    ): Promise<Map<number, SourceMatchPoints[]>> {
        const matches = await this.reader.read(chartingMatchesFile);
        const bySeason = new Map<number, SourceMatchPoints[]>();
        const byId = new Map<string, SourceMatchPoints>();
        for (const match of matches) {
            const date = parseCompactDate(match.Date);
            if (!date) continue;
            const season = seasonOf(date);
            if (season < from || season > to) continue;
            const source: SourceMatchPoints = {
                source: "MATCH_CHARTING",
                sourceId: match.match_id!,
                firstPlayer: match["Player 1"]!,
                secondPlayer: match["Player 2"]!,
                candidates: { kind: "date", date, round: match.Round! },
                points: [],
            };
            byId.set(source.sourceId, source);
            const others = bySeason.get(season);
            if (others) others.push(source);
            else bySeason.set(season, [source]);
        }
        for (const file of chartingPointFiles) {
            const rows = await this.reader.read(file);
            // The files leave a few points far from their place.
            rows.sort((a, b) => Number(a.Pt) - Number(b.Pt));
            for (const row of rows) {
                const match = byId.get(row.match_id!);
                if (!match) continue;
                report.rowsRead++;
                const point = readChartedRow(row);
                if (point) match.points.push(point);
            }
        }
        return bySeason;
    }
}

/** The new season starts in the last days of December. */
function seasonOf(date: string): number {
    const year = Number(date.slice(0, 4));
    return date.slice(5) >= "12-26" ? year + 1 : year;
}

function readChartedRow(row: Row) {
    const [setsOne, setsTwo] = [toInt(row.Set1), toInt(row.Set2)];
    const [gamesOne, gamesTwo] = [toInt(row.Gm1), toInt(row.Gm2)];
    if (setsOne === null || setsTwo === null) return null;
    if (!/^[12]$/.test(row.Svr!) || !/^[12]$/.test(row.PtWinner!)) return null;
    return {
        setNo: setsOne + setsTwo + 1,
        sourceGameNo: (gamesOne ?? 0) + (gamesTwo ?? 0) + 1,
        isServedByFirst: row.Svr === "1",
        isWonByFirst: row.PtWinner === "1",
        serveKmh: null,
        ...parseChartedPoint(row["1st"]!, row["2nd"]!),
    };
}

/** Whether the first player won this match, or null when it isn't theirs. */
function sideOf(match: MatchToFind, first: string, second: string) {
    if (
        isSamePlayer(match.winnerName, first) &&
        isSamePlayer(match.loserName, second)
    ) {
        return "winner";
    }
    if (
        isSamePlayer(match.loserName, first) &&
        isSamePlayer(match.winnerName, second)
    ) {
        return "loser";
    }
    return null;
}

/**
 * Two players may meet twice in a month: takes the tournament that started
 * last before the day of the match. And twice in the ATP Finals: takes the round.
 */
function closest(
    found: MatchToFind[],
    candidates: SourceMatchPoints["candidates"],
): MatchToFind | null {
    if (found.length <= 1) return found[0] ?? null;
    if (candidates.kind === "tournament") return null;
    const [last, previous] = found
        .filter((match) => match.startsOn <= candidates.date)
        .sort((a, b) => b.startsOn.localeCompare(a.startsOn));
    if (!last) return null;
    if (last.startsOn !== previous?.startsOn) return last;
    const inRound = found.filter(
        ({ startsOn, round }) =>
            startsOn === last.startsOn && round === candidates.round,
    );
    return inRound.length === 1 ? inRound[0]! : null;
}
