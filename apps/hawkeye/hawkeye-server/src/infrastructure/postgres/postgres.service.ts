import { Injectable, type OnModuleDestroy } from "@nestjs/common";
import { Pool, type PoolClient } from "pg";

/** Rows sent in one statement. */
const BATCH_SIZE = 20_000;

/** Name and Postgres type of each column, in the order of the rows' cells. */
export type Columns = Record<string, string>;

/**
 * Plain Postgres for the pipeline: it writes millions of rows, which would take
 * hours through Prisma's models.
 */
@Injectable()
export class PostgresService implements OnModuleDestroy {
    private readonly pool: Pool;
    /** Postgres then refuses any write, so a bug can't damage the data. */
    isReadOnly = false;

    constructor(databaseUrl: string) {
        this.pool = new Pool({ connectionString: databaseUrl, max: 4 });
    }

    async onModuleDestroy() {
        await this.pool.end();
    }

    async query<Row extends object>(
        sql: string,
        values: unknown[] = [],
    ): Promise<Row[]> {
        if (this.isReadOnly) {
            return this.transaction(async (client) => {
                const { rows } = await client.query<Row>(sql, values);
                return rows;
            });
        }
        const { rows } = await this.pool.query<Row>(sql, values);
        return rows;
    }

    async transaction<Result>(
        run: (client: PoolClient) => Promise<Result>,
    ): Promise<Result> {
        const client = await this.pool.connect();
        try {
            await client.query(this.isReadOnly ? "BEGIN READ ONLY" : "BEGIN");
            const result = await run(client);
            await client.query("COMMIT");
            return result;
        } catch (error) {
            await client.query("ROLLBACK");
            throw error;
        } finally {
            client.release();
        }
    }
}

/**
 * Inserts many rows, one array per column. `suffix` comes after them, as `new`:
 * a WHERE, an ON CONFLICT.
 */
export async function insertMany(
    client: PoolClient,
    table: string,
    columns: Columns,
    rows: unknown[][],
    suffix = "",
): Promise<void> {
    const names = Object.keys(columns);
    const parameters = Object.values(columns).map(
        (type, i) => `$${i + 1}::${type}[]`,
    );
    const sql = `INSERT INTO ${table} (${names.join(", ")})
        SELECT * FROM unnest(${parameters.join(", ")})
            AS new (${names.join(", ")}) ${suffix}`;
    for (let start = 0; start < rows.length; start += BATCH_SIZE) {
        const batch = rows.slice(start, start + BATCH_SIZE);
        await client.query(
            sql,
            names.map((_, i) => batch.map((row) => row[i])),
        );
    }
}
