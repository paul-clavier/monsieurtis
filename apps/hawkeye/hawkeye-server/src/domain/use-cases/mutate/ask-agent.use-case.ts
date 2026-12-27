import { QUESTIONS_PER_DAY, QUESTIONS_PER_VISITOR } from "@/app.constants";
import type { AgentQuestionRepository } from "@/domain/agent/agent-question.repository";
import type { AgentClient } from "@/domain/agent/agent.client";
import { TooManyQuestionsError } from "@/domain/agent/agent.error";
import { createToken, hashToken } from "@/domain/agent/question-token";
import type { SqlReader } from "@/domain/agent/sql-reader";
import {
    AGENT_CLIENT,
    AGENT_QUESTION_REPOSITORY,
    SQL_READER,
} from "@/domain/injection-tokens";
import { UnavailableError } from "@/utils/errors";
import type {
    AgentEvent,
    AgentMessage,
} from "@monsieurtis/hawkeye-interfaces/dto/agent.dto";
import { Inject, Injectable } from "@nestjs/common";
import type { UseCase } from "../use-case";

export interface AskAgentPort {
    messages: AgentMessage[];
    /** Who asks, without saying who it is. */
    visitor: string;
    signal: AbortSignal;
}

/** Throws before the first event when the question can't be asked. */
@Injectable()
export class AskAgentUseCase implements UseCase<
    AskAgentPort,
    AsyncIterable<AgentEvent>
> {
    constructor(
        @Inject(AGENT_CLIENT) private readonly agent: AgentClient,
        @Inject(SQL_READER) private readonly reader: SqlReader,
        @Inject(AGENT_QUESTION_REPOSITORY)
        private readonly questions: AgentQuestionRepository,
    ) {}

    get isAvailable(): boolean {
        return this.agent.isAvailable && this.reader.isAvailable;
    }

    async execute(port: AskAgentPort): Promise<AsyncIterable<AgentEvent>> {
        if (!this.isAvailable) {
            throw new UnavailableError("The agent isn't switched on yet.");
        }
        const token = createToken();
        const started = await this.questions.start(
            { visitor: port.visitor, tokenHash: hashToken(token) },
            { perVisitor: QUESTIONS_PER_VISITOR, perDay: QUESTIONS_PER_DAY },
        );
        if (started !== "started") throw new TooManyQuestionsError(started);
        return this.answer(port, token);
    }

    private async *answer(
        { messages, signal }: AskAgentPort,
        token: string,
    ): AsyncGenerator<AgentEvent> {
        try {
            yield* this.agent.ask({ messages, token }, signal);
        } finally {
            // Its pass ends with the answer.
            await this.questions.finish(hashToken(token));
        }
    }
}
