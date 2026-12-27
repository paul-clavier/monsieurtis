import type {
    AgentQuestionRepository,
    QuestionLimits,
    QuestionStart,
} from "@/domain/agent/agent-question.repository";
import { Injectable } from "@nestjs/common";
import { PostgresService } from "../postgres.service";

/** After it, a question is over, even if nobody said so. */
const LONGEST = "interval '3 minutes'";
/** One per visitor at a time, in two tabs at most. */
const MOST_OPEN = 2;

@Injectable()
export class PostgresAgentQuestionRepository implements AgentQuestionRepository {
    constructor(private readonly postgres: PostgresService) {}

    async start(
        { visitor, tokenHash }: { visitor: string; tokenHash: string },
        { perVisitor, perDay }: QuestionLimits,
    ): Promise<QuestionStart> {
        const [row] = await this.postgres.write<{ result: QuestionStart }>(
            async (client) => {
                // One at a time: two questions can't both be the last one.
                await client.query(
                    "SELECT pg_advisory_xact_lock(hashtext('agent_question'))",
                );
                await client.query(
                    "DELETE FROM agent_question WHERE asked_at < now() - interval '2 days'",
                );
                return client.query<{ result: QuestionStart }>(
                    `WITH today AS (
                        SELECT count(*) AS asked,
                            count(*) FILTER (WHERE visitor = $1) AS mine,
                            count(*) FILTER (WHERE visitor = $1
                                AND finished_at IS NULL
                                AND asked_at > now() - ${LONGEST}) AS open
                        FROM agent_question
                        WHERE asked_at > now() - interval '1 day'
                    ), decision AS (
                        SELECT CASE
                            WHEN open >= ${MOST_OPEN} THEN 'busy'
                            WHEN mine >= $3::int THEN 'visitor-limit'
                            WHEN asked >= $4::int THEN 'day-limit'
                            ELSE 'started'
                        END AS result FROM today
                    ), added AS (
                        INSERT INTO agent_question (visitor, token_hash)
                        SELECT $1, $2 FROM decision WHERE result = 'started'
                    )
                    SELECT result FROM decision`,
                    [visitor, tokenHash, perVisitor, perDay],
                );
            },
        );
        return row!.result;
    }

    async takeQuery(tokenHash: string, most: number): Promise<boolean> {
        const rows = await this.postgres.write((client) =>
            client.query(
                `UPDATE agent_question SET queries = queries + 1
                WHERE token_hash = $1 AND finished_at IS NULL
                    AND asked_at > now() - ${LONGEST} AND queries < $2
                RETURNING id`,
                [tokenHash, most],
            ),
        );
        return rows.length === 1;
    }

    async finish(tokenHash: string): Promise<void> {
        await this.postgres.write((client) =>
            client.query(
                "UPDATE agent_question SET finished_at = now() WHERE token_hash = $1",
                [tokenHash],
            ),
        );
    }
}
