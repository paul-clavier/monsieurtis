import type {
    ColumnId,
    DatasetId,
} from "@monsieurtis/hawkeye-interfaces/domain/dataset.entity";
import {
    type ColumnType,
    columnOf,
} from "@monsieurtis/hawkeye-interfaces/domain/dataset.entity";
import type {
    DatasetFilter,
    DatasetGroupsQuery,
    DatasetRowsQuery,
} from "@monsieurtis/hawkeye-interfaces/dto/dataset.dto";
import {
    COUNT,
    PAGE_SIZE,
} from "@monsieurtis/hawkeye-interfaces/dto/dataset.dto";

/** Where the columns of a dataset are. Everything here is ours, and constant. */
interface DatasetSql<TId extends DatasetId> {
    from: string;
    /** Each row once, in the order when nothing else is asked. */
    order: string;
    columns: Record<ColumnId<TId>, string>;
}

const nameOf = (player: string) =>
    `(${player}.first_name || ' ' || ${player}.last_name)`;
const share = (part: string, all: string) =>
    `round(100.0 * ${part} / nullif(${all}, 0), 1)`;

const EVENT = {
    tournament: "t.name",
    season: "t.season_year",
    category: "t.category",
    surface: "t.surface",
    startsOn: "t.starts_on",
};
const WINNER = "JOIN player w ON w.id = m.winner_id";
const LOSER = "JOIN player l ON l.id = m.loser_id";

/** Left joins on a key cost nothing when no column of theirs is asked. */
const DATASETS_SQL: { [TId in DatasetId]: DatasetSql<TId> } = {
    matches: {
        from: `match m LEFT JOIN tournament t ON t.id = m.tournament_id
            LEFT ${WINNER} LEFT ${LOSER}
            LEFT JOIN match_stats ws ON ws.match_id = m.id AND ws.is_winner
            LEFT JOIN match_stats ls ON ls.match_id = m.id AND NOT ls.is_winner`,
        order: "t.starts_on DESC, m.round DESC, m.id",
        columns: {
            ...EVENT,
            round: "m.round",
            winner: nameOf("w"),
            loser: nameOf("l"),
            score: "m.score",
            winnerRank: "m.winner_rank",
            loserRank: "m.loser_rank",
            minutes: "m.minutes",
            sets: "(SELECT count(*) FROM match_set s WHERE s.match_id = m.id)",
            winnerAces: "ws.aces",
            loserAces: "ls.aces",
            ending: "m.ending",
            winnerCountry: "w.country",
            loserCountry: "l.country",
        },
    },
    stats: {
        from: `match_stats s JOIN match m ON m.id = s.match_id
            LEFT JOIN tournament t ON t.id = m.tournament_id
            LEFT JOIN player p ON p.id
                = CASE WHEN s.is_winner THEN m.winner_id ELSE m.loser_id END
            LEFT JOIN player o ON o.id
                = CASE WHEN s.is_winner THEN m.loser_id ELSE m.winner_id END`,
        order: "t.starts_on DESC, m.round DESC, m.id, s.is_winner DESC",
        columns: {
            ...EVENT,
            player: nameOf("p"),
            opponent: nameOf("o"),
            isWinner: "s.is_winner",
            round: "m.round",
            aces: "s.aces",
            doubleFaults: "s.double_faults",
            firstServesIn: share("s.first_serves_in", "s.serve_points"),
            firstServesWon: share("s.first_serves_won", "s.first_serves_in"),
            secondServesWon: share(
                "s.second_serves_won",
                "(s.serve_points - s.first_serves_in)",
            ),
            serviceGames: "s.service_games",
            breakPointsSaved: "s.break_points_saved",
            breakPointsFaced: "s.break_points_faced",
            minutes: "m.minutes",
        },
    },
    results: {
        from: `entry e LEFT JOIN tournament t ON t.id = e.tournament_id
            LEFT JOIN player p ON p.id = e.player_id`,
        order: "t.starts_on DESC, e.tournament_id, e.reached DESC, e.player_id",
        columns: {
            ...EVENT,
            player: nameOf("p"),
            country: "p.country",
            reached: "e.reached",
            points: "e.points",
            seed: "e.seed",
            entryType: "e.entry_type",
        },
    },
    players: {
        from: "player_career c JOIN player p ON p.id = c.player_id",
        order: "c.titles DESC, c.wins DESC, p.id",
        columns: {
            player: nameOf("p"),
            country: "p.country",
            bornOn: "p.born_on",
            hand: "p.hand",
            heightCm: "p.height_cm",
            bestRank: "c.best_rank",
            weeksAtNo1: "c.weeks_at_no_1",
            titles: "c.titles",
            slamTitles: "c.slam_titles",
            wins: "c.wins",
            losses: "c.losses",
            winRate: share("c.wins", "(c.wins + c.losses)"),
            firstSeason: "c.first_season",
            lastSeason: "c.last_season",
        },
    },
    tournaments: {
        // A team event has several matches in its final, and no champion.
        from: `tournament t LEFT JOIN LATERAL (
                SELECT m.winner_id, m.loser_id, m.score FROM match m
                WHERE m.tournament_id = t.id AND m.round = 'F'
                    AND t.category NOT IN ('TEAM_EVENT', 'DAVIS_CUP')
                LIMIT 1
            ) m ON true LEFT ${WINNER} LEFT ${LOSER}`,
        order: "t.starts_on DESC, t.id",
        columns: {
            ...EVENT,
            city: "t.city",
            sponsor: "t.sponsor_name",
            drawSize: "t.draw_size",
            champion: nameOf("w"),
            finalist: nameOf("l"),
            score: "m.score",
        },
    },
    rankings: {
        from: "ranking_snapshot r LEFT JOIN player p ON p.id = r.player_id",
        order: "r.date DESC, r.rank, r.player_id",
        columns: {
            date: "r.date",
            rank: "r.rank",
            player: nameOf("p"),
            country: "p.country",
            points: "r.points",
        },
    },
    points: {
        from: `point x JOIN match m ON m.id = x.match_id
            LEFT JOIN tournament t ON t.id = m.tournament_id
            LEFT JOIN player sv ON sv.id
                = CASE WHEN x.served_by_winner THEN m.winner_id ELSE m.loser_id END
            LEFT JOIN player rc ON rc.id
                = CASE WHEN x.served_by_winner THEN m.loser_id ELSE m.winner_id END`,
        order: "x.match_id DESC, x.no",
        columns: {
            tournament: EVENT.tournament,
            season: EVENT.season,
            category: EVENT.category,
            surface: EVENT.surface,
            round: "m.round",
            server: nameOf("sv"),
            receiver: nameOf("rc"),
            setNo: "x.set_no",
            gameNo: "x.game_no",
            no: "x.no",
            isWonByServer: "(x.won_by_winner = x.served_by_winner)",
            outcome: "x.outcome",
            serveNo: "x.serve_no",
            serveKmh: "x.serve_kmh",
            rallyLength: "x.rally_length",
        },
    },
};

interface Statement {
    sql: string;
    values: unknown[];
}

/** Throws for a name that isn't ours: nothing else gets in the SQL. */
function find(
    id: DatasetId,
    column: string,
): { sql: string; type: ColumnType } {
    const columns: Record<string, string> = DATASETS_SQL[id].columns;
    const type = columnOf(id, column)?.type;
    if (!type || !Object.hasOwn(columns, column)) {
        throw new Error(`No column ${column} in ${id}`);
    }
    return { sql: columns[column]!, type };
}

/** What a caller sent is only ever a value, given apart from the SQL. */
function toWhere(id: DatasetId, filters: DatasetFilter[]): Statement {
    const values: unknown[] = [];
    const conditions = filters.map(({ column, operator, value }) => {
        const { sql, type } = find(id, column);
        if (operator === "isEmpty") return `${sql} IS NULL`;
        if (operator === "isNotEmpty") return `${sql} IS NOT NULL`;
        values.push(value);
        const cast = { text: "text", number: "float8", date: "date" };
        const given = `$${values.length}`;
        if (operator === "anyOf") return `${sql}::text = ANY(${given}::text[])`;
        if (type === "boolean") return `${sql} = ${given}::boolean`;
        if (type === "enum") return `${sql}::text = ${given}::text`;
        const typed = `${given}::${cast[type]}`;
        switch (operator) {
            case "contains":
                return `position(lower(${typed}) IN lower(${sql})) > 0`;
            case "isNot":
                return `lower(${sql}) IS DISTINCT FROM lower(${typed})`;
            case "is":
                return type === "text"
                    ? `lower(${sql}) = lower(${typed})`
                    : `${sql} = ${typed}`;
            case "atLeast":
                return `${sql} >= ${typed}`;
            case "atMost":
                return `${sql} <= ${typed}`;
        }
    });
    return {
        sql: conditions.length ? `WHERE ${conditions.join(" AND ")}` : "",
        values,
    };
}

const direction = (isDescending: boolean) =>
    `${isDescending ? "DESC" : "ASC"} NULLS LAST`;
/** One more than a page: it says whether there is another. */
const toPage = (page: number) =>
    `LIMIT ${PAGE_SIZE + 1} OFFSET ${Number(page) * PAGE_SIZE}`;

/** As a page of the site reads it: dates in text, numbers as numbers. */
const asCell = ({ sql, type }: { sql: string; type: ColumnType }) =>
    type === "number"
        ? `(${sql})::float8`
        : type === "date"
          ? `${sql}::text`
          : sql;

export function toRowsSql(id: DatasetId, query: DatasetRowsQuery): Statement {
    const { from, order } = DATASETS_SQL[id];
    const { columns, filters, sort, page } = query;
    const where = toWhere(id, filters);
    const sorted = sort
        ? `${find(id, sort.column).sql} ${direction(sort.isDescending)}, `
        : "";
    return {
        sql: `SELECT ${columns.map((column) => asCell(find(id, column))).join(", ")}
            FROM ${from} ${where.sql}
            ORDER BY ${sorted}${order} ${toPage(page)}`,
        values: where.values,
    };
}

export function toGroupsSql(
    id: DatasetId,
    query: DatasetGroupsQuery,
): Statement & { summaries: string[] } {
    const { filters, groupBy, sort, page } = query;
    const key = find(id, groupBy);
    const where = toWhere(id, filters);
    const summaries = Object.entries(query.summaries);
    // By position: 1 is the key, 2 the count, then the summaries.
    const sortedBy =
        sort.column === groupBy
            ? 1
            : sort.column === COUNT
              ? 2
              : 3 + summaries.findIndex(([column]) => column === sort.column);
    return {
        sql: `SELECT ${[
            asCell(key),
            "count(*)::int",
            ...summaries.map(
                ([column, summary]) =>
                    `round(${{ avg: "avg", sum: "sum", min: "min", max: "max" }[summary]}(${find(id, column).sql})::numeric, 1)::float8`,
            ),
        ].join(", ")}
            FROM ${DATASETS_SQL[id].from} ${where.sql}
            GROUP BY 1
            ORDER BY ${sortedBy} ${direction(sort.isDescending)}, 1 ${toPage(page)}`,
        values: where.values,
        summaries: summaries.map(([column]) => column),
    };
}

export function toCountSql(id: DatasetId, filters: DatasetFilter[]): Statement {
    const where = toWhere(id, filters);
    return {
        sql: `SELECT count(*)::int FROM ${DATASETS_SQL[id].from} ${where.sql}`,
        values: where.values,
    };
}
