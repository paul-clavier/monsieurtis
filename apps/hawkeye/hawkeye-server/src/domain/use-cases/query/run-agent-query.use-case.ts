import type { AgentQuestionRepository } from "@/domain/agent/agent-question.repository";
import { hashToken } from "@/domain/agent/question-token";
import type { SqlReader } from "@/domain/agent/sql-reader";
import {
    AGENT_QUESTION_REPOSITORY,
    SQL_READER,
} from "@/domain/injection-tokens";
import { ForbiddenError, UnavailableError } from "@/utils/errors";
import type { SqlRows } from "@monsieurtis/hawkeye-interfaces/dto/agent.dto";
import { Inject, Injectable } from "@nestjs/common";
import type { UseCase } from "../use-case";

/** For one question, those refused or wrong included. */
export const MOST_QUERIES = 12;

export interface RunAgentQueryPort {
    token: string;
    sql: string;
}

@Injectable()
export class RunAgentQueryUseCase implements UseCase<
    RunAgentQueryPort,
    SqlRows
> {
    constructor(
        @Inject(SQL_READER) private readonly reader: SqlReader,
        @Inject(AGENT_QUESTION_REPOSITORY)
        private readonly questions: AgentQuestionRepository,
    ) {}

    async execute({ token, sql }: RunAgentQueryPort): Promise<SqlRows> {
        if (!this.reader.isAvailable) {
            throw new UnavailableError("The agent isn't switched on yet.");
        }
        if (!(await this.questions.takeQuery(hashToken(token), MOST_QUERIES))) {
            throw new ForbiddenError("No more queries for this question.");
        }
        return this.reader.read(sql);
    }
}
