import { AGENT_TABLES } from "@monsieurtis/hawkeye-interfaces/domain/agent-schema";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkSql } from "./sql-guard";

const ALLOWED = {
    "a join, filters, a group": `
        SELECT p.first_name || ' ' || p.last_name AS player, count(*) AS wins,
            round(100.0 * count(*) FILTER (WHERE m.minutes > 180) / count(*), 1) AS long
        FROM match m
        JOIN player p ON p.id = m.winner_id
        JOIN tournament t ON t.id = m.tournament_id
        WHERE t.surface = 'CLAY' AND t.category IN ('GRAND_SLAM', 'MASTERS_1000')
            AND t.season_year BETWEEN 2005 AND 2010 AND m.score IS NOT NULL
            AND p.last_name ILIKE 'nad%' AND t.name NOT LIKE '%x%'
        GROUP BY p.id, p.first_name, p.last_name
        HAVING count(*) >= 10
        ORDER BY wins DESC NULLS LAST, 1 LIMIT 10 OFFSET 0;`,
    "CTEs and windows": `
        WITH won AS (
            SELECT winner_id AS id, row_number() OVER (PARTITION BY winner_id ORDER BY starts_on) AS no
            FROM match JOIN tournament t ON t.id = tournament_id
        ), best(id, no) AS (SELECT id, max(no) FROM won GROUP BY 1)
        SELECT *, lag(no) OVER w, sum(no) OVER (ORDER BY no ROWS BETWEEN 3 PRECEDING AND CURRENT ROW) AS s
        FROM best WINDOW w AS (ORDER BY no)`,
    "every kind of subquery": `
        SELECT (SELECT max(rank) FROM ranking_snapshot r WHERE r.player_id = p.id) AS worst
        FROM player p
        WHERE EXISTS (SELECT 1 FROM entry e WHERE e.player_id = p.id AND e.reached >= 'SF'::round)
            AND id NOT IN (SELECT player_id FROM player_career)
            AND id = ANY (SELECT winner_id FROM match) AND id = ANY(ARRAY[1, 2])
            AND (id, country) IN (VALUES (1, 'FRA'))`,
    "dates, cases, casts": `
        SELECT extract(year FROM age(current_date, born_on))::int AS age,
            CASE hand WHEN 'L' THEN 'left' ELSE 'other' END AS hand,
            CASE WHEN height_cm > 200 THEN true ELSE false END AS tall,
            coalesce(height_cm, 0) AS h, nullif(country, '') AS c,
            greatest(1, 2), CAST('2020-01-01' AS date) + interval '1 day' AS d,
            to_char(born_on, 'YYYY') AS y, date_trunc('month', born_on::timestamp) AS m,
            position('a' IN last_name) AS p, substring(last_name FROM 1 FOR 2) AS s,
            trim(both ' ' FROM last_name) AS t, avg(height_cm::numeric(6,2)) OVER () AS a
        FROM player WHERE born_on IS DISTINCT FROM NULL AND last_name ~* '^f'`,
    "sets, laterals, rollups": `
        SELECT DISTINCT ON (surface) surface, n FROM (
            SELECT surface, count(*) AS n FROM tournament GROUP BY ROLLUP (surface)
        ) x LEFT JOIN LATERAL (SELECT 1 AS one) y ON true CROSS JOIN stage
        UNION ALL (SELECT 'HARD', 1 EXCEPT SELECT 'CLAY', 2) ORDER BY 1`,
    medians: `SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY minutes) AS m FROM match`,
    "words that only look bad": `
        SELECT 'DROP TABLE player; DELETE' AS "delete" FROM player -- update
        WHERE last_name <> 'pg_sleep(10)' /* set_config */`,
};

const REFUSED = {
    // Writes, in every way in.
    "DELETE FROM player": "Only SELECT",
    "UPDATE player SET country = 'X'": "Only SELECT",
    "INSERT INTO player VALUES (1)": "Only SELECT",
    "TRUNCATE player": "Only SELECT",
    "DROP TABLE player": "Only SELECT",
    "MERGE INTO player p USING season s ON true WHEN MATCHED THEN DELETE":
        "Only SELECT",
    "WITH x AS (DELETE FROM player RETURNING *) SELECT * FROM x": "DeleteStmt",
    "WITH x AS (UPDATE player SET hand = 'L' RETURNING 1) SELECT 1":
        "UpdateStmt",
    "WITH x AS (INSERT INTO season VALUES (1) RETURNING 1) SELECT 1":
        "InsertStmt",
    "SELECT * INTO copy FROM player": "intoClause",
    "CREATE TABLE copy AS SELECT 1": "Only SELECT",
    "SELECT * FROM player FOR UPDATE": "lockingClause",
    "SELECT * FROM (SELECT * FROM player FOR SHARE) x": "lockingClause",
    // More than one, hidden or not.
    "SELECT 1; DELETE FROM player": "one query",
    "SELECT 1;;SELECT 2": "one query",
    "SELECT 1 /* */; COMMIT": "one query",
    "SELECT 1) q; DELETE FROM player; --": "valid SQL",
    "SELECT 1 /* ": "valid SQL",
    // Everything else that a session does.
    "COPY player TO PROGRAM 'id'": "Only SELECT",
    "SET ROLE postgres": "Only SELECT",
    "RESET ROLE": "Only SELECT",
    "SET statement_timeout = 0": "Only SELECT",
    "DO $$ BEGIN END $$": "Only SELECT",
    "CALL x()": "Only SELECT",
    "EXPLAIN ANALYZE SELECT 1": "Only SELECT",
    "LISTEN x": "Only SELECT",
    COMMIT: "Only SELECT",
    "": "empty",
    ";": "empty",
    "-- nothing": "no query",
    // Functions.
    "SELECT set_config('statement_timeout', '0', false)": "set_config",
    "SELECT pg_sleep(100)": "pg_sleep",
    "SELECT pg_catalog.pg_sleep(100)": "pg_sleep",
    'SELECT "pg_sleep"(100)': "pg_sleep",
    'SELECT U&"\\0070g_sleep"(100)': "pg_sleep",
    "SELECT * FROM pg_sleep(1)": "RangeFunction",
    "SELECT * FROM generate_series(1, 1000000000)": "RangeFunction",
    "SELECT generate_series(1, 1000000000)": "generate_series",
    "SELECT pg_read_file('/etc/passwd')": "pg_read_file",
    "SELECT lo_import('/etc/passwd')": "lo_import",
    "SELECT dblink('host=evil', 'select 1')": "dblink",
    "SELECT query_to_xml('delete from player', true, true, '')": "query_to_xml",
    "SELECT pg_terminate_backend(1)": "pg_terminate_backend",
    "SELECT pg_advisory_lock(1)": "pg_advisory_lock",
    "SELECT nextval('import_run_id_seq')": "nextval",
    "SELECT current_setting('x')": "current_setting",
    "SELECT public.count(*) FROM player": "public.count",
    "SELECT 1 ORDER BY pg_sleep(1)": "pg_sleep",
    "SELECT 1 LIMIT pg_sleep(1)": "pg_sleep",
    "SELECT count(*) FILTER (WHERE pg_sleep(1) IS NULL) FROM player":
        "pg_sleep",
    "SELECT sum(1) OVER (ORDER BY pg_sleep(1))": "pg_sleep",
    "SELECT CASE WHEN true THEN pg_sleep(1) END": "pg_sleep",
    // A function in disguise.
    "SELECT p.json_agg FROM player p": "json_agg",
    "SELECT p.row_to_json FROM player p": "row_to_json",
    // Who and where we are.
    "SELECT current_user": "current_date",
    "SELECT session_user": "current_date",
    "SELECT version()": "version",
    // What isn't for it.
    "SELECT * FROM agent_question": "no table agent_question",
    "SELECT * FROM import_run": "no table import_run",
    "SELECT * FROM _prisma_migrations": "no table",
    "SELECT * FROM pg_roles": "no table pg_roles",
    "SELECT * FROM pg_catalog.pg_roles": "catalogname|schemaname",
    "SELECT * FROM information_schema.tables": "schemaname",
    "SELECT * FROM public.player": "schemaname",
    "TABLE pg_authid": "no table",
    "SELECT * FROM constructor": "no table",
    "SELECT (SELECT rolname FROM pg_roles LIMIT 1)": "no table",
    "SELECT 1 UNION SELECT 1 FROM pg_roles": "no table",
    "WITH pg_roles AS (SELECT 1) SELECT * FROM pg_roles": "Rename",
    // What would fill the memory, or never end.
    "WITH RECURSIVE x AS (SELECT 1 UNION ALL SELECT 1 FROM x) SELECT * FROM x":
        "recursive",
    "SELECT repeat('x', 1000000000)": "repeat",
    "SELECT lpad('x', 1000000000)": "lpad",
    "SELECT string_agg(name, '') FROM tournament": "string_agg",
    "SELECT array_agg(id) FROM point": "array_agg",
    "SELECT replace('a', 'a', 'aa')": "replace",
    [`SELECT ${Array.from({ length: 30 }, () => "'a'").join(" || ")}`]:
        "Too many",
    [`SELECT 1 FROM ${Array.from({ length: 30 }, (_, i) => `point p${i}`).join(", ")}`]:
        "Too many",
    [`SELECT ${"1 + ".repeat(2000)} 1`]: "too long",
    // Types and operators.
    "SELECT 'player'::regclass": "regclass",
    "SELECT '1'::public.surface": "public.surface",
    "SELECT '<a/>'::xml": "xml",
    "SELECT 1 OPERATOR(pg_catalog.+) 1": "operator",
    "SELECT '{}'::jsonb -> 'a'": "isn't allowed",
    "SELECT $1": "ParamRef",
    'SELECT name COLLATE "C" FROM tournament': "CollateClause",
    "SELECT * FROM tournament TABLESAMPLE SYSTEM (1)": "RangeTableSample",
    "SELECT * FROM JSON_TABLE('[]', '$' COLUMNS (a int PATH '$'))":
        "isn't allowed",
};

describe("checkSql", () => {
    it.each(Object.entries(ALLOWED))("lets through %s", async (_, sql) => {
        await expect(checkSql(sql)).resolves.toContain("SELECT");
    });

    it.each(Object.entries(REFUSED))("refuses %s", async (sql, reason) => {
        await expect(checkSql(sql)).rejects.toThrow(new RegExp(reason));
    });

    it("survives a query that is too deep, and reads the next one", async () => {
        const deep = `SELECT ${"(".repeat(1900)}1${")".repeat(1900)}`;
        await checkSql(deep).catch(() => null);
        await expect(checkSql("SELECT 1")).resolves.toBe("SELECT 1");
        await expect(checkSql("DELETE FROM player")).rejects.toThrow();
    });
});

it("gives its role the same tables", () => {
    const script = readFileSync("src/infrastructure/prisma/reader.ts", "utf8");
    const tables = /const TABLES =\s+"([^"]+)"/.exec(script)?.[1]?.split(", ");
    expect(tables?.sort()).toEqual(Object.keys(AGENT_TABLES).sort());
});
