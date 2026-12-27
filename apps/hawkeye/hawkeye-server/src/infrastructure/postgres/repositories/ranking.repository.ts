import {
    type Career,
    EVENT_DAYS,
    LONG_EVENT_DAYS,
    type MandatoryEvent,
    type RankingResult,
} from "@/domain/ranking/ranking.calculator";
import type {
    PeriodFilter,
    PeriodPoints,
    PlayerResults,
    RankingRepository,
} from "@/domain/ranking/ranking.repository";
import { addDays } from "@/utils/date";
import type {
    PlayerResult,
    RankedPlayer,
    RankingSnapshot,
} from "@monsieurtis/hawkeye-interfaces/domain/ranking.entity";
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

    async findLastDate(): Promise<string | null> {
        const [row] = await this.postgres.query<{ date: string | null }>(
            "SELECT max(date)::text AS date FROM ranking_snapshot",
        );
        return row?.date ?? null;
    }

    async findResults(
        date: string,
        top: number,
        until = date,
    ): Promise<PlayerResults[]> {
        const since = addDays(date, -PERIOD_DAYS);
        const [players, results, events] = await Promise.all([
            this.postgres.query<
                RankedPlayer &
                    Career &
                    Pick<PlayerResults, "officialRank" | "officialPoints">
            >(
                `SELECT ${PLAYER_COLUMNS},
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
                        t.label, t.surface, e.reached,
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
                     AND t.starts_on BETWEEN $3 AND $4`,
                [date, top, since, until],
            ),
            // The rank of each player when the entries closed.
            this.postgres.query<MandatoryEvent & { playerId: number }>(
                `SELECT ${TOURNAMENT_COLUMNS}, r.player_id AS "playerId", r.rank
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
                     AND t.starts_on BETWEEN $3 AND $4`,
                [date, top, since, until],
            ),
        ]);
        const resultsOf = Map.groupBy(results, ({ playerId }) => playerId);
        const eventsOf = Map.groupBy(events, ({ playerId }) => playerId);
        return players.map((row) => {
            const { age, years, matches, officialRank, officialPoints } = row;
            const { id, firstName, lastName, country } = row;
            return {
                player: { id, firstName, lastName, country },
                officialRank,
                officialPoints,
                career: { age, years, matches },
                results: resultsOf.get(id) ?? [],
                mandatoryEvents: eventsOf.get(id) ?? [],
            };
        });
    }

    async findPeriod(
        filter: PeriodFilter,
        search: string,
        limit: number,
    ): Promise<{ total: number; rows: PeriodPoints[] }> {
        const rows = await this.postgres.query<
            RankedPlayer & Omit<PeriodPoints, "player"> & { total: number }
        >(
            `WITH won AS (
                 SELECT e.player_id, t.name, t.category, t.surface,
                        count(*) AS tournaments,
                        coalesce(sum(${PERIOD_POINTS}), 0) AS points,
                        count(*) FILTER (WHERE e.points IS NULL) AS unknown
                 FROM tournament t JOIN entry e ON e.tournament_id = t.id
                 WHERE ${IN_PERIOD}
                 GROUP BY 1, 2, 3, 4
             ), ranked AS (
                 SELECT player_id, sum(points)::int AS points,
                        sum(tournaments)::int AS tournaments,
                        sum(unknown)::int AS unknown,
                        rank() OVER (ORDER BY sum(points) DESC)::int AS rank,
                        json_agg(json_build_object(
                            'tournament', name, 'category', category,
                            'surface', surface, 'points', points
                        )) FILTER (WHERE points > 0) AS splits
                 FROM won GROUP BY 1 HAVING sum(points) > 0
             )
             SELECT ${PLAYER_COLUMNS}, r.points, r.tournaments, r.unknown,
                    r.rank, r.splits, count(*) OVER ()::int AS total
             FROM ranked r JOIN player p ON p.id = r.player_id
             WHERE $5 = '' OR position(
                 lower($5) IN lower(p.first_name || ' ' || p.last_name)
             ) > 0
             ORDER BY r.rank, p.last_name, p.id LIMIT $6`,
            [...periodValues(filter), search, limit],
        );
        return {
            total: rows[0]?.total ?? 0,
            rows: rows.map((row) => {
                const { id, firstName, lastName, country } = row;
                const { rank, points, tournaments, unknown, splits } = row;
                const player = { id, firstName, lastName, country };
                return { rank, player, points, tournaments, unknown, splits };
            }),
        };
    }

    findPlayerPeriod(
        playerId: number,
        filter: PeriodFilter,
    ): Promise<PlayerResult[]> {
        return this.postgres.query<PlayerResult>(
            `SELECT t.id AS "tournamentId", t.name, t.label, t.category,
                    t.surface, t.starts_on::text AS "startsOn", e.reached,
                    ${PERIOD_POINTS} AS points, true AS "isCounted",
                    NULL AS "dropsOn"
             FROM tournament t JOIN entry e ON e.tournament_id = t.id
             WHERE ${IN_PERIOD} AND e.player_id = $5
             ORDER BY points DESC NULLS LAST, t.starts_on`,
            [...periodValues(filter), playerId],
        );
    }
}

const PLAYER_COLUMNS = `p.id, p.first_name AS "firstName",
    p.last_name AS "lastName", p.country`;

const TOURNAMENT_COLUMNS = `t.id AS "tournamentId", t.name, t.category,
    t.season_year AS season, t.starts_on::text AS "startsOn",
    t.draw_size AS "drawSize"`;

/** By its last day: a tournament over the new year is of the new one. */
const IN_PERIOD = `t.starts_on
        + CASE WHEN t.draw_size >= 96 THEN ${LONG_EVENT_DAYS} ELSE ${EVENT_DAYS} END
        BETWEEN $1::date AND $2::date
    AND ($3::tournament_category[] = '{}' OR t.category = ANY($3))
    AND ($4::surface[] = '{}' OR t.surface = ANY($4))`;

/** Points doubled in 2009: those before too, to compare them with the next. */
const PERIOD_POINTS = `e.points * CASE
    WHEN t.season_year < 2009 AND $2::date >= '2009-01-01' THEN 2 ELSE 1 END`;

const periodValues = ({ from, to, categories, surfaces }: PeriodFilter) => [
    from,
    to,
    categories,
    surfaces,
];
