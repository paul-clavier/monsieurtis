import type {
    ImportReport,
    ImportRunRepository,
} from "@/domain/import-run/import-run.repository";
import { Injectable } from "@nestjs/common";
import { insertMany, PostgresService } from "../postgres.service";

@Injectable()
export class PostgresImportRunRepository implements ImportRunRepository {
    constructor(private readonly postgres: PostgresService) {}

    async start(step: string, seasons: string): Promise<number> {
        const [run] = await this.postgres.query<{ id: number }>(
            `INSERT INTO import_run (step, seasons, status)
             VALUES ($1, $2, 'RUNNING')
             RETURNING id`,
            [step, seasons],
        );
        return run!.id;
    }

    async succeed(id: number, report: ImportReport): Promise<void> {
        await this.postgres.transaction(async (client) => {
            await client.query(
                `UPDATE import_run SET status = 'SUCCEEDED', finished_at = now(),
                     rows_read = $2, rows_loaded = $3 WHERE id = $1`,
                [id, report.rowsRead, report.rowsLoaded],
            );
            await insertMany(
                client,
                "import_issue",
                { run_id: "int", kind: "text", key: "text", detail: "text" },
                report.issues.map((issue) => [
                    id,
                    issue.kind,
                    issue.key,
                    issue.detail ?? null,
                ]),
            );
            // Only the last issues are worth the space.
            await client.query(
                `DELETE FROM import_issue i USING import_run r, import_run last
                 WHERE i.run_id = r.id AND last.id = $1
                     AND r.step = last.step AND r.seasons = last.seasons
                     AND r.id < $1`,
                [id],
            );
        });
    }

    async fail(id: number, error: string): Promise<void> {
        await this.postgres.query(
            `UPDATE import_run SET status = 'FAILED', finished_at = now(),
                 error = $2 WHERE id = $1`,
            [id, error],
        );
    }

    async cleanUp(): Promise<void> {
        await this.postgres.query("VACUUM (ANALYZE, SKIP_LOCKED)");
    }
}
