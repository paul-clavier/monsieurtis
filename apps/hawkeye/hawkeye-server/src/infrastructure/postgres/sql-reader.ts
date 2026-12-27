import { READER_DATABASE_URL } from "@/app.constants";
import { SqlFailedError, SqlRefusedError } from "@/domain/agent/agent.error";
import type { SqlReader } from "@/domain/agent/sql-reader";
import { TooSlowError, UnavailableError } from "@/utils/errors";
import type { SqlRows } from "@monsieurtis/hawkeye-interfaces/dto/agent.dto";
import { MOST_ROWS } from "@monsieurtis/hawkeye-interfaces/dto/agent.dto";
import { Injectable, Logger, type OnModuleDestroy } from "@nestjs/common";
import {
    DatabaseError,
    Pool,
    type PoolClient,
    type QueryArrayConfig,
} from "pg";
import { checkSql } from "./sql-guard";

const LONGEST_MS = 8_000;
const STOPPED = "57014";
/** Of what Postgres says, what is about the query: its data, and its syntax. */
const ABOUT_THE_QUERY = /^(21|22|42)/;
/** A row that is longer isn't sent: 200 of them are at most 1.6 MB. */
const LONGEST_ROW = 8_000;

/**
 * Runs the SQL of the agent and of the playground, once checked, as a role that can only read a few tables,
 * in a transaction that is read-only, short, and always cancelled.
 */
@Injectable()
export class PostgresSqlReader implements SqlReader, OnModuleDestroy {
    private readonly logger = new Logger(PostgresSqlReader.name);
    private readonly pool: Pool | null;

    constructor(databaseUrl = READER_DATABASE_URL) {
        this.pool = databaseUrl
            ? new Pool({
                  connectionString: databaseUrl,
                  // Whatever it asks, the rest of the site has the others. The playground
                  // takes two at most, so that the agent always has one.
                  max: 3,
                  connectionTimeoutMillis: 10_000,
              })
            : null;
        this.pool?.on("error", (error) => this.logger.error(error.message));
    }

    get isAvailable(): boolean {
        return this.pool !== null;
    }

    async onModuleDestroy() {
        await this.pool?.end();
    }

    async read(text: string): Promise<SqlRows> {
        if (!this.pool) throw new UnavailableError("There is no reader");
        const sql = await checkSql(text);
        const client = await this.pool.connect();
        try {
            await client.query("BEGIN READ ONLY");
            await client.query(
                `SET LOCAL statement_timeout = ${LONGEST_MS};
                SET LOCAL lock_timeout = 1000;
                SET LOCAL work_mem = '16MB';
                SET LOCAL max_parallel_workers_per_gather = 0`,
            );
            return await readRows(client, sql);
        } catch (error) {
            throw this.explain(error);
        } finally {
            // A connection that may not be clean is closed, not used again.
            const isClean = await client.query("ROLLBACK").then(
                () => true,
                () => false,
            );
            client.release(!isClean);
        }
    }

    /** The agent is told what it can correct, and nothing else. */
    private explain(error: unknown): unknown {
        if (!(error instanceof DatabaseError)) return error;
        if (error.code === STOPPED) return new TooSlowError();
        if (error.code && ABOUT_THE_QUERY.test(error.code)) {
            return new SqlFailedError(
                [error.message, error.hint].filter(Boolean).join(". "),
            );
        }
        this.logger.error(error.message);
        return new SqlFailedError("The database couldn't run this query");
    }
}

async function readRows(client: PoolClient, sql: string): Promise<SqlRows> {
    // Between brackets, on lines of its own: a last comment can't hide the rest.
    const query = `(\n${sql}\n) AS q`;
    const { fields } = await run(client, `SELECT q.* FROM ${query} LIMIT 0`);
    const columns = fields.map(({ name }) => name);
    const twice = columns.find((name, i) => columns.indexOf(name) !== i);
    if (twice) {
        throw new SqlRefusedError(
            `Two columns are named ${twice}: give each its own name`,
        );
    }
    // As text, and cut there: what is too long never leaves the database.
    const { rows } = await run<[string]>(
        client,
        `SELECT left(row_to_json(q)::text, ${LONGEST_ROW + 1})
        FROM ${query} LIMIT ${MOST_ROWS + 1}`,
    );
    return {
        columns,
        rows: rows.slice(0, MOST_ROWS).map(([row]) => {
            if (row.length > LONGEST_ROW) {
                throw new SqlRefusedError("A row is too long: ask for less");
            }
            const cells = JSON.parse(row) as Record<string, unknown>;
            return columns.map((name) => toCell(cells[name]));
        }),
        hasMore: rows.length > MOST_ROWS,
    };
}

/** The protocol that takes one statement only, whatever is in the text. */
const run = <Row extends unknown[]>(client: PoolClient, text: string) =>
    client.query<Row>({
        text,
        rowMode: "array",
        queryMode: "extended",
    } as QueryArrayConfig);

const toCell = (value: unknown): SqlRows["rows"][number][number] =>
    value === null || value === undefined
        ? null
        : typeof value === "object"
          ? JSON.stringify(value)
          : (value as string | number | boolean);
