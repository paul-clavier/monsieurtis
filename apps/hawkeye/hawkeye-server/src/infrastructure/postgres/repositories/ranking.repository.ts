import {
    type Career,
    countsFrom,
    countsUntil,
    isMandatory,
    masters1000Exemptions,
    type RankingResult,
} from "@/domain/ranking/ranking.calculator";
import type {
    PlayerResults,
    RankingRepository,
} from "@/domain/ranking/ranking.repository";
import { addDays } from "@/utils/date";
import type { RankingSnapshot } from "@monsieurtis/hawkeye-interfaces/domain/ranking.entity";
import { Injectable } from "@nestjs/common";
import { insertMany, PostgresService } from "../postgres.service";

/** Results of 52 weeks, and the length of a tournament. */
const PERIOD_DAYS = 400;
/** Entries close 6 weeks before an event, on the ranking of that day. */
const ENTRY_DEADLINE_DAYS = 42;

@Injectable()
export class PostgresRankingRepository implements RankingRepository {
    constructor(private readonly postgres: PostgresService) {}

    async saveMany(snapshots: RankingSnapshot[]): Promise<void> {
        await this.postgres.transaction((client) =>
            insertMany(
                client,
                "ranking_snapshot",
                {
                    date: "date",
                    player_id: "int",
                    rank: "smallint",
                    points: "int",
                },
                snapshots.map(({ date, playerId, rank, points }) => [
                    date,
                    playerId,
                    rank,
                    points,
                ]),
                `WHERE NOT EXISTS (
                     SELECT 1 FROM ranking_snapshot r
                     WHERE (r.date, r.player_id) = (new.date, new.player_id)
                         AND (r.rank, r.points)
                             IS NOT DISTINCT FROM (new.rank, new.points)
                 )
                 ON CONFLICT (date, player_id) DO UPDATE SET
                     rank = excluded.rank, points = excluded.points`,
            ),
        );
    }

    async findYearEndDates(): Promise<string[]> {
        const rows = await this.postgres.query<{ date: string }>(
            `SELECT max(date)::text AS date FROM ranking_snapshot
             GROUP BY extract(year FROM date)
             HAVING max(date) >= make_date(extract(year FROM max(date))::int, 12, 1)
             ORDER BY 1`,
        );
        // The first season lacks the results of the year before.
        return rows.map(({ date }) => date);
    }

    async findResults(date: string, top: number): Promise<PlayerResults[]> {
        const since = addDays(date, -PERIOD_DAYS);
        const [players, results, mandatory] = await Promise.all([
            this.postgres.query<
                Omit<PlayerResults, "results" | "missed"> & Career
            >(
                `SELECT p.id AS "playerId",
                        p.first_name || ' ' || p.last_name AS "playerName",
                        r.rank AS "officialRank", r.points AS "officialPoints",
                        date_part('year', age(
                            date_trunc('year', r.date), p.born_on
                        ))::int AS age,
                        c.years, c.matches
                 FROM ranking_snapshot r JOIN player p ON p.id = r.player_id
                 CROSS JOIN LATERAL (
                     SELECT count(*)::int AS matches,
                            coalesce(
                                extract(year FROM r.date) - min(t.season_year), 0
                            )::int AS years
                     FROM match m JOIN tournament t ON t.id = m.tournament_id
                     WHERE (m.winner_id = p.id OR m.loser_id = p.id)
                         AND m.round >= 'R128'
                         AND t.category NOT IN ('CHALLENGER', 'ITF')
                         AND t.starts_on < date_trunc('year', r.date)
                 ) c
                 WHERE r.date = $1 AND r.rank <= $2 AND r.points IS NOT NULL
                 ORDER BY r.rank`,
                [date, top],
            ),
            this.postgres.query<RankingResult & { playerId: number }>(
                `SELECT e.player_id AS "playerId", ${TOURNAMENT_COLUMNS},
                        e.reached >= 'R128' AS "isMainDraw", e.points,
                        (
                            SELECT n.starts_on::text FROM tournament n
                            WHERE n.category = t.category
                                AND t.category = 'ATP_FINALS'
                                AND n.season_year = t.season_year + 1
                        ) AS "nextStartsOn"
                 FROM ranking_snapshot r
                 JOIN entry e ON e.player_id = r.player_id
                 JOIN tournament t ON t.id = e.tournament_id
                 WHERE r.date = $1 AND r.rank <= $2
                     AND t.starts_on BETWEEN $3 AND $1`,
                [date, top, since],
            ),
            // The rank of each player when the entries closed.
            this.postgres.query<
                Omit<RankingResult, "points"> & {
                    playerId: number;
                    rank: number;
                }
            >(
                `SELECT ${TOURNAMENT_COLUMNS}, true AS "isMainDraw",
                        r.player_id AS "playerId", r.rank
                 FROM tournament t
                 CROSS JOIN LATERAL (
                     SELECT max(date) AS date FROM ranking_snapshot
                     WHERE date <= t.starts_on - ${ENTRY_DEADLINE_DAYS}
                 ) d
                 JOIN ranking_snapshot r ON r.date = d.date
                 JOIN ranking_snapshot now
                     ON now.player_id = r.player_id AND now.date = $1
                     AND now.rank <= $2
                 WHERE t.category IN ('GRAND_SLAM', 'MASTERS_1000')
                     AND t.starts_on BETWEEN $3 AND $1`,
                [date, top, since],
            ),
        ]);
        const resultsOf = Map.groupBy(results, ({ playerId }) => playerId);
        const mandatoryOf = Map.groupBy(mandatory, ({ playerId }) => playerId);
        return players.map((player) => {
            const own = resultsOf.get(player.playerId) ?? [];
            const entered = new Set(
                own
                    .filter(({ isMainDraw }) => isMainDraw)
                    .map(({ tournamentId }) => tournamentId),
            );
            const skipped = (mandatoryOf.get(player.playerId) ?? []).filter(
                (event) =>
                    isMandatory(event) &&
                    !entered.has(event.tournamentId) &&
                    countsFrom(event) <= date &&
                    date < countsUntil(event) &&
                    event.rank <= lastDirectEntry(event.drawSize),
            );
            const slams = skipped.filter(
                ({ category }) => category === "GRAND_SLAM",
            ).length;
            const { age, years, matches, ...official } = player;
            const exemptions = masters1000Exemptions({ age, years, matches });
            const missed =
                slams + Math.max(0, skipped.length - slams - exemptions);
            return { ...official, results: own, missed };
        });
    }
}

const TOURNAMENT_COLUMNS = `t.id AS "tournamentId", t.name, t.category,
    t.season_year AS season, t.starts_on::text AS "startsOn",
    t.draw_size AS "drawSize"`;

/** About the last rank that gets in without qualifying. */
function lastDirectEntry(drawSize: number | null): number {
    if ((drawSize ?? 0) >= 128) return 100;
    return (drawSize ?? 0) >= 96 ? 75 : 42;
}
