import type {
    Measure,
    RecordDefinition,
    RecordScope,
    StreakOf,
} from "@/domain/record/record.catalog";
import type { RecordRepository } from "@/domain/record/record.repository";
import type { RecordHolder } from "@monsieurtis/hawkeye-interfaces/domain/record.entity";
import { Injectable } from "@nestjs/common";
import type { PoolClient } from "pg";
import { PostgresService } from "../postgres.service";

const HOLDERS = 10;
/** After a year without a match, a streak is over. */
const ACTIVE_DAYS = 365;
/** From March to August 2020, the ATP froze its ranking and counted no week. */
const LONGEST_WEEK_DAYS = 28;

@Injectable()
export class PostgresRecordRepository implements RecordRepository {
    constructor(private readonly postgres: PostgresService) {}

    refresh(records: RecordDefinition[]): Promise<number> {
        return this.postgres.transaction(async (client) => {
            await client.query(TOUR_MATCHES);
            await client.query("DELETE FROM record_holder");
            let count = 0;
            for (const { id, measure } of records) {
                count += await save(client, id, measure);
            }
            return count;
        });
    }

    refreshCareers(): Promise<number> {
        return this.postgres.transaction(async (client) => {
            await client.query(TOUR_MATCHES);
            const { rowCount } = await client.query(CAREERS);
            return rowCount ?? 0;
        });
    }

    async findHolders(): Promise<Map<string, RecordHolder[]>> {
        const rows = await this.postgres.query<{
            recordId: string;
            holders: RecordHolder[];
        }>(
            `SELECT h.record_id AS "recordId", json_agg(json_build_object(
                 'rank', h.rank, 'player', ${playerJson("p")},
                 'value', h.value,
                 'opponent', CASE WHEN o.id IS NOT NULL THEN ${playerJson("o")} END,
                 'tournament', CASE WHEN t.id IS NOT NULL THEN json_build_object(
                     'name', t.name, 'season', t.season_year,
                     'category', t.category
                 ) END,
                 'detail', h.detail, 'from', h.from_date, 'to', h.to_date,
                 'isOngoing', h.is_ongoing
             ) ORDER BY h.no) AS holders
             FROM record_holder h JOIN player p ON p.id = h.player_id
             LEFT JOIN player o ON o.id = h.opponent_id
             LEFT JOIN tournament t ON t.id = h.tournament_id
             GROUP BY 1`,
        );
        return new Map(
            rows.map(({ recordId, holders }) => [recordId, holders]),
        );
    }
}

const playerJson = (alias: string) => `json_build_object(
    'id', ${alias}.id, 'firstName', ${alias}.first_name,
    'lastName', ${alias}.last_name, 'country', ${alias}.country)`;

async function save(
    client: PoolClient,
    id: string,
    measure: Measure,
): Promise<number> {
    const isLowestBest =
        "order" in measure && measure.order === "youngest" ? "ASC" : "DESC";
    // Equals: who did it first.
    const { rowCount } = await client.query(
        `INSERT INTO record_holder (record_id, no, rank, player_id, value,
             opponent_id, tournament_id, detail, from_date, to_date, is_ongoing)
         SELECT $1, row_number() OVER best, rank() OVER (ORDER BY value ${isLowestBest}),
                player_id, value, opponent_id, tournament_id, detail,
                from_date, to_date, is_ongoing
         FROM (${toSql(measure)}) held
         WHERE value > 0
         WINDOW best AS (
             ORDER BY value ${isLowestBest}, to_date NULLS LAST, player_id
         )
         ORDER BY 2 LIMIT ${HOLDERS}`,
        [id],
    );
    return rowCount ?? 0;
}

/**
 * The main tour: main draws, without the events that don't count (Next Gen
 * Finals), and the matches that were played. `tour_player` has two rows for
 * each match, one for each player, in the order they were played.
 */
const TOUR_MATCHES = `
    CREATE TEMP TABLE tour_match ON COMMIT DROP AS
        SELECT m.id, m.tournament_id, t.name, t.category, t.surface,
               t.starts_on, t.season_year, m.round, m.winner_id, m.loser_id,
               m.winner_rank, m.loser_rank, m.best_of, m.minutes, m.ending,
               m.has_all_points, m.point_source,
               row_number() OVER (ORDER BY t.starts_on, m.round, m.id) AS seq
        FROM match m JOIN tournament t ON t.id = m.tournament_id
        WHERE t.category NOT IN ('CHALLENGER', 'ITF', 'NEXT_GEN_FINALS')
            AND m.round >= 'R128'
            AND m.ending IN ('COMPLETED', 'RETIRED', 'DEFAULTED');
    CREATE TEMP TABLE tour_player ON COMMIT DROP AS
        SELECT m.*, side.is_winner,
               CASE WHEN side.is_winner THEN winner_id ELSE loser_id END AS player_id,
               CASE WHEN side.is_winner THEN loser_id ELSE winner_id END AS opponent_id,
               CASE WHEN side.is_winner THEN loser_rank ELSE winner_rank END
                   AS opponent_rank
        FROM tour_match m CROSS JOIN (VALUES (true), (false)) side (is_winner);
    CREATE INDEX ON tour_match (id);
    ANALYZE tour_match;
    ANALYZE tour_player;`;

/** Who won a title, or lost a final. Team events have no champion. */
const TITLE_CATEGORIES = `t.category IN ('GRAND_SLAM', 'MASTERS_1000', 'ATP_500',
    'ATP_250', 'ATP_FINALS', 'OLYMPICS')`;
const TITLES = `entry e JOIN tournament t ON t.id = e.tournament_id
    JOIN player p ON p.id = e.player_id
    WHERE ${TITLE_CATEGORIES} AND e.reached = 'W'`;

/** Every column that `save` reads, in no order. Those not given are null. */
const COLUMNS = {
    opponent_id: "NULL::int",
    tournament_id: "NULL::int",
    detail: "NULL::text",
    from_date: "NULL::date",
    to_date: "NULL::date",
    is_ongoing: "false",
};
const select = (
    value: string,
    others: Partial<Record<keyof typeof COLUMNS | "player_id", string>> = {},
) => {
    const columns = { player_id: "player_id", ...COLUMNS, ...others };
    return `SELECT (${value})::float AS value, ${Object.entries(columns)
        .map(([name, sql]) => `${sql} AS ${name}`)
        .join(", ")}`;
};

/** The scope comes from the catalog, never from a caller. */
const inScope = ({ surface, category }: RecordScope = {}, table = "t") =>
    [
        surface && `AND ${table}.surface = '${surface}'`,
        category && `AND ${table}.category = '${category}'`,
    ]
        .filter(Boolean)
        .join(" ");

const PER = {
    career: { group: "", detail: "NULL::text" },
    season: { group: ", t.season_year", detail: "t.season_year::text" },
    event: { group: ", t.name", detail: "t.name" },
};
const DATES = {
    from_date: "min(t.starts_on)",
    to_date: "max(t.starts_on)",
};
/** Of one match, `t` being a row of `tour_player`. */
const MATCH = {
    opponent_id: "t.opponent_id",
    tournament_id: "t.tournament_id",
    from_date: "t.starts_on",
    to_date: "t.starts_on",
};
/** Games of a set, or of a match, that a clock can be checked against. */
const GAMES = `(SELECT sum(s.winner_games + s.loser_games) FROM match_set s
    WHERE s.match_id = t.id)`;
const SET_WAS_FINISHED = `greatest(s.winner_games, s.loser_games) >= 6 AND (
    abs(s.winner_games - s.loser_games) >= 2 OR ${`(
        greatest(s.winner_games, s.loser_games) = 7
        AND least(s.winner_games, s.loser_games) = 6)`})`;
const IS_TIE_BREAK = `greatest(s.winner_games, s.loser_games) = 7
    AND least(s.winner_games, s.loser_games) = 6`;
/** Of the player of a row of `tour_player`. */
const WON_SET = "(s.winner_games > s.loser_games) = t.is_winner";
const STATS =
    "tour_player t JOIN match_stats x ON x.match_id = t.id AND x.is_winner = t.is_winner";

function toSql(measure: Measure): string {
    const scope = inScope(measure.scope);
    switch (measure.of) {
        case "titles": {
            const { group, detail } = PER[measure.per];
            return `${select("count(*)", { ...DATES, detail })}
                FROM ${TITLES} ${scope} GROUP BY e.player_id${group}`;
        }
        case "finals":
            return `${select("count(*)", DATES)}
                FROM entry e JOIN tournament t ON t.id = e.tournament_id
                WHERE ${TITLE_CATEGORIES} AND e.reached IN ('F', 'W') ${scope}
                GROUP BY e.player_id`;
        case "titles-in-a-row-at-an-event":
            return `${select("count(*)", {
                detail: "name",
                from_date: "min(starts_on)",
                to_date: "max(starts_on)",
                is_ongoing: "bool_or(is_last)",
            })} FROM (
                SELECT player_id, name, starts_on, edition = editions AS is_last,
                       edition - row_number() OVER (
                           PARTITION BY name, player_id ORDER BY edition
                       ) AS run
                FROM (
                    SELECT t.id, t.name, t.starts_on,
                           row_number() OVER (PARTITION BY t.name ORDER BY t.starts_on) AS edition,
                           count(*) OVER (PARTITION BY t.name) AS editions
                    FROM tournament t WHERE ${TITLE_CATEGORIES} AND EXISTS (
                        SELECT 1 FROM entry e
                        WHERE e.tournament_id = t.id AND e.reached = 'W'
                    )
                ) editions
                JOIN entry e ON e.tournament_id = editions.id AND e.reached = 'W'
            ) won GROUP BY player_id, name, run`;
        case "champion-age":
            return `${select("t.starts_on - p.born_on", {
                player_id: "e.player_id",
                tournament_id: "t.id",
                from_date: "t.starts_on",
                to_date: "t.starts_on",
            })} FROM ${TITLES} AND p.born_on IS NOT NULL ${scope}`;
        case "champion-rank":
            // The same for all their matches: any will do.
            return `${select("max(t.winner_rank)", {
                player_id: "t.winner_id",
                tournament_id: "t.tournament_id",
                from_date: "min(t.starts_on)",
                to_date: "min(t.starts_on)",
            })} FROM tour_match t
                WHERE t.round = 'F' AND ${TITLE_CATEGORIES} ${scope}
                GROUP BY t.winner_id, t.tournament_id`;

        case "wins": {
            const { group, detail } = PER[measure.per];
            return `${select("count(*)", { ...DATES, detail })}
                FROM tour_player t WHERE t.is_winner ${scope}
                GROUP BY player_id${group}`;
        }
        case "wins-over-top-10":
            return `${select("count(*)", DATES)} FROM tour_player t
                WHERE t.is_winner AND t.opponent_rank <= 10 ${scope}
                GROUP BY player_id`;
        case "sets-6-0":
            return `${select("count(*)", DATES)} FROM tour_player t
                JOIN match_set s ON s.match_id = t.id
                WHERE ${WON_SET} AND least(s.winner_games, s.loser_games) = 0
                    AND ${SET_WAS_FINISHED} ${scope}
                GROUP BY player_id`;
        case "tie-breaks-won":
            return `${select("count(*)", DATES)} FROM tour_player t
                JOIN match_set s ON s.match_id = t.id
                WHERE ${WON_SET} AND ${IS_TIE_BREAK} ${scope}
                GROUP BY player_id`;
        case "streak":
            return streakSql(measure.what, scope);

        case "match-figure": {
            const { figure } = measure;
            if (figure === "minutes") {
                // Some clocks were left running: no game takes 7 minutes.
                return `${select("t.minutes", { ...MATCH, player_id: "t.player_id" })}
                    FROM tour_player t WHERE t.is_winner
                        AND t.minutes <= 7 * ${GAMES} ${scope}`;
            }
            if (figure === "games") {
                return `${select(GAMES, { ...MATCH, player_id: "t.player_id" })}
                    FROM tour_player t WHERE t.is_winner ${scope}`;
            }
            const column = {
                aces: "x.aces",
                "double-faults": "x.double_faults",
                "break-points-saved": "x.break_points_saved",
            }[figure];
            return `${select(column, { ...MATCH, player_id: "t.player_id" })}
                FROM ${STATS} WHERE ${column} IS NOT NULL ${scope}`;
        }
        case "aces": {
            const { group, detail } = PER[measure.per];
            return `${select("sum(x.aces)", { ...DATES, detail })}
                FROM ${STATS} WHERE x.aces IS NOT NULL ${scope}
                GROUP BY player_id${group}`;
        }
        case "rate":
            return rateSql(measure.rate, measure.atLeast, scope);

        case "fastest-serve":
            return `SELECT DISTINCT ON (player_id) * FROM (
                ${select("speed", {
                    ...MATCH,
                    player_id: "t.player_id",
                })} FROM (
                    SELECT match_id, served_by_winner, serve_kmh AS speed,
                           lead(serve_kmh) OVER fastest AS next,
                           row_number() OVER fastest AS no
                    FROM point WHERE serve_no = 1 AND serve_kmh IS NOT NULL
                    WINDOW fastest AS (
                        PARTITION BY match_id, served_by_winner
                        ORDER BY serve_kmh DESC
                    )
                ) x JOIN tour_player t
                    ON t.id = x.match_id AND t.is_winner = x.served_by_winner
                -- The radar misreads some: a real one has another close to it.
                WHERE x.no = 1 AND x.speed - x.next <= 5 ${scope}
            ) serves ORDER BY player_id, value DESC, to_date`;
        case "longest-rally":
            return `${select("x.rally_length", {
                ...MATCH,
                player_id: "t.player_id",
            })} FROM point x JOIN tour_player t
                    ON t.id = x.match_id AND t.is_winner = x.won_by_winner
                WHERE x.rally_length >= 30 ${scope}`;

        case "weeks-in-top":
            return `${select("sum(weeks)", {
                from_date: "min(date)",
                to_date: "max(date)",
                is_ongoing: "bool_or(is_last)",
            })} FROM (
                SELECT r.player_id, w.*, w.no - row_number() OVER (
                    PARTITION BY r.player_id ORDER BY w.no
                ) AS run
                FROM (${WEEKS}) w
                JOIN ranking_snapshot r ON r.date = w.date
                WHERE r.rank <= ${measure.top}
            ) held GROUP BY player_id${measure.isInARow ? ", run" : ""}`;
        case "seasons-ended-no-1":
            return `${select("count(*)", {
                from_date: "min(date)",
                to_date: "max(date)",
            })} FROM ranking_snapshot WHERE rank = 1 AND date IN (
                SELECT max(date) FROM ranking_snapshot
                GROUP BY extract(year FROM date)
                HAVING extract(month FROM max(date)) = 12
            ) GROUP BY player_id`;
        case "no-1-age":
            return `${select(
                `${measure.order === "youngest" ? "min" : "max"}(r.date - p.born_on)`,
                {
                    from_date:
                        measure.order === "youngest"
                            ? "min(r.date)"
                            : "max(r.date)",
                    to_date:
                        measure.order === "youngest"
                            ? "min(r.date)"
                            : "max(r.date)",
                },
            )} FROM ranking_snapshot r JOIN player p ON p.id = r.player_id
                WHERE r.rank = 1 GROUP BY r.player_id`;
        case "ranking-points":
            return `SELECT DISTINCT ON (player_id) * FROM (
                ${select("points", { from_date: "date", to_date: "date" })}
                FROM ranking_snapshot
                WHERE date >= '2009-01-05' AND rank <= 10 AND points IS NOT NULL
            ) weeks ORDER BY player_id, value DESC, to_date`;
    }
}

/** Each ranking, and for how many weeks it was the last one. */
const WEEKS = `
    SELECT date, no, next IS NULL AS is_last,
           CASE WHEN next - date <= ${LONGEST_WEEK_DAYS}
               THEN round((next - date) / 7.0) ELSE 1 END AS weeks
    FROM (
        SELECT date, row_number() OVER (ORDER BY date) AS no,
               lead(date) OVER (ORDER BY date) AS next
        FROM (SELECT DISTINCT date FROM ranking_snapshot) dates
    ) dated`;

/**
 * Rows in a row that are all won: `n` counts the rows of a player, and `n` minus
 * the count of those won only moves on a lost one. The best of each player.
 */
function streakSql(what: StreakOf, scope: string): string {
    switch (what) {
        case "wins":
            return acrossMatches("t.is_winner", "", scope);
        case "losses":
            return acrossMatches("NOT t.is_winner", "", scope);
        case "sets":
            return acrossMatches(
                WON_SET,
                "JOIN match_set s ON s.match_id = t.id",
                `AND ${SET_WAS_FINISHED} ${scope}`,
            );
        case "tie-breaks":
            return acrossMatches(
                WON_SET,
                "JOIN match_set s ON s.match_id = t.id",
                `AND ${IS_TIE_BREAK} ${scope}`,
            );
        case "games":
            return inMatch(
                "SELECT match_id, set_no * 1000 + no AS seq, won_by_winner AS side, true AS is_won FROM game",
                "PARTITION BY match_id",
                scope,
            );
        case "points":
            return inMatch(
                "SELECT match_id, no AS seq, won_by_winner AS side, true AS is_won FROM point",
                "PARTITION BY match_id",
                scope,
            );
        case "service-points":
            return inMatch(
                "SELECT match_id, no AS seq, served_by_winner AS side, won_by_winner = served_by_winner AS is_won FROM point",
                "PARTITION BY match_id, side",
                scope,
            );
        case "aces":
            return inMatch(
                "SELECT match_id, no AS seq, served_by_winner AS side, outcome = 'ACE' AS is_won FROM point",
                "PARTITION BY match_id, side",
                scope,
            );
    }
}

const acrossMatches = (isWon: string, join: string, where: string) => {
    const order = `t.seq${join && ", s.no"}`;
    return `SELECT DISTINCT ON (player_id) * FROM (
        ${select("count(*)", {
            from_date: "min(starts_on)",
            to_date: "max(starts_on)",
            is_ongoing: `max(n) = max(last) AND max(starts_on)
                > (SELECT max(starts_on) FROM tour_match) - ${ACTIVE_DAYS}`,
        })} FROM (
            SELECT t.player_id, t.starts_on, ${isWon} AS is_won,
                   row_number() OVER one AS n,
                   count(*) OVER (PARTITION BY t.player_id) AS last,
                   row_number() OVER one
                       - count(*) FILTER (WHERE ${isWon}) OVER one AS run
            FROM tour_player t ${join} WHERE true ${where}
            WINDOW one AS (PARTITION BY t.player_id ORDER BY ${order})
        ) played WHERE is_won GROUP BY player_id, run
    ) streaks ORDER BY player_id, value DESC, to_date`;
};

/** `side`: whether it is the winner of the match who has the streak. */
const inMatch = (rows: string, partition: string, scope: string) => `
    SELECT DISTINCT ON (player_id) * FROM (
        ${select("x.streak", { ...MATCH, player_id: "t.player_id" })} FROM (
            SELECT match_id, side, count(*) AS streak FROM (
                SELECT match_id, side, is_won,
                       row_number() OVER (${partition} ORDER BY seq)
                           - row_number() OVER (
                               PARTITION BY match_id, side, is_won ORDER BY seq
                           ) AS run
                FROM (${rows}) numbered
            ) played WHERE is_won GROUP BY match_id, side, run
        ) x JOIN tour_player t ON t.id = x.match_id AND t.is_winner = x.side
        WHERE t.has_all_points ${scope}
    ) streaks ORDER BY player_id, value DESC, to_date`;

function rateSql(
    rate: (Measure & { of: "rate" })["rate"],
    atLeast: number,
    scope: string,
): string {
    const share = (won: string, all: string) =>
        `100.0 * count(*) FILTER (WHERE ${won}) / count(*) FILTER (WHERE ${all})`;
    const having = (all: string) =>
        `GROUP BY player_id HAVING count(*) FILTER (WHERE ${all}) >= ${atLeast}`;
    switch (rate) {
        case "match-wins":
            return `${select(share("t.is_winner", "true"), DATES)}
                FROM tour_player t WHERE true ${scope} ${having("true")}`;
        case "deciding-set-wins":
            return `${select(share("t.is_winner", "true"), DATES)}
                FROM tour_player t
                WHERE t.ending = 'COMPLETED' AND t.best_of = (
                    SELECT count(*) FROM match_set s WHERE s.match_id = t.id
                ) ${scope} ${having("true")}`;
        case "tie-break-wins":
            return `${select(share(WON_SET, "true"), DATES)}
                FROM tour_player t JOIN match_set s ON s.match_id = t.id
                WHERE ${IS_TIE_BREAK} ${scope} ${having("true")}`;
        case "service-games-held":
            return `${select(
                `100.0 * (1 - sum(x.break_points_faced - x.break_points_saved)::float
                    / sum(x.service_games))`,
                DATES,
            )} FROM ${STATS}
                WHERE x.service_games > 0 AND x.break_points_faced IS NOT NULL
                    AND x.break_points_saved IS NOT NULL ${scope}
                ${having("true")}`;
        case "first-serves-in":
            return `${select(
                "100.0 * sum(x.first_serves_in) / sum(x.serve_points)",
                DATES,
            )} FROM ${STATS}
                WHERE x.serve_points > 0 AND x.first_serves_in IS NOT NULL
                    ${scope} ${having("true")}`;
        case "aces-per-match":
            return `${select("avg(x.aces)", DATES)} FROM ${STATS}
                WHERE x.aces IS NOT NULL ${scope} ${having("true")}`;
    }
}

const CAREERS = `
    INSERT INTO player_career AS old (player_id, wins, losses, titles,
        slam_titles, best_rank, weeks_at_no_1, first_season, last_season)
    SELECT p.id, coalesce(m.wins, 0), coalesce(m.losses, 0),
           coalesce(c.titles, 0), coalesce(c.slams, 0), r.best,
           coalesce(n.weeks, 0), m.first, m.last
    FROM player p
    LEFT JOIN (
        SELECT player_id, count(*) FILTER (WHERE is_winner) AS wins,
               count(*) FILTER (WHERE NOT is_winner) AS losses,
               min(season_year) AS first, max(season_year) AS last
        FROM tour_player GROUP BY 1
    ) m ON m.player_id = p.id
    LEFT JOIN (
        SELECT e.player_id, count(*) AS titles,
               count(*) FILTER (WHERE t.category = 'GRAND_SLAM') AS slams
        FROM ${TITLES} GROUP BY 1
    ) c ON c.player_id = p.id
    LEFT JOIN (
        SELECT player_id, min(rank) AS best FROM ranking_snapshot GROUP BY 1
    ) r ON r.player_id = p.id
    LEFT JOIN (
        SELECT r.player_id, sum(w.weeks) AS weeks
        FROM (${WEEKS}) w JOIN ranking_snapshot r ON r.date = w.date
        WHERE r.rank = 1 GROUP BY 1
    ) n ON n.player_id = p.id
    WHERE m.player_id IS NOT NULL OR r.player_id IS NOT NULL
    ON CONFLICT (player_id) DO UPDATE SET
        wins = excluded.wins, losses = excluded.losses,
        titles = excluded.titles, slam_titles = excluded.slam_titles,
        best_rank = excluded.best_rank,
        weeks_at_no_1 = excluded.weeks_at_no_1,
        first_season = excluded.first_season, last_season = excluded.last_season
    -- A row written again takes its space twice, until a vacuum.
    WHERE (old.wins, old.losses, old.titles, old.slam_titles, old.best_rank,
            old.weeks_at_no_1, old.first_season, old.last_season)
        IS DISTINCT FROM (excluded.wins, excluded.losses, excluded.titles,
            excluded.slam_titles, excluded.best_rank, excluded.weeks_at_no_1,
            excluded.first_season, excluded.last_season)`;
