import { VISITOR_SECRET } from "@/app.constants";
import { AskAgentUseCase } from "@/domain/use-cases/mutate/ask-agent.use-case";
import { RunAgentQueryUseCase } from "@/domain/use-cases/query/run-agent-query.use-case";
import {
    AskAgent,
    SqlQuery,
    type SqlRows,
} from "@monsieurtis/hawkeye-interfaces/dto/agent.dto";
import {
    CurrentUser,
    RequireAuth,
    type AuthenticatedRequest,
} from "@monsieurtis/ory-nest";
import {
    Body,
    Controller,
    Get,
    Headers,
    HttpCode,
    Post,
    Res,
} from "@nestjs/common";
import type { Response } from "express";
import { ZodValidationPipe } from "nestjs-zod";
import { hashOfDay } from "../visitor";

@Controller("agent")
export class AgentController {
    constructor(
        private readonly askAgent: AskAgentUseCase,
        private readonly runQuery: RunAgentQueryUseCase,
    ) {}

    @Get()
    find(): { isAvailable: boolean } {
        return { isAvailable: this.askAgent.isAvailable };
    }

    /** A line of JSON for each event, as they come. */
    @Post("ask")
    @RequireAuth()
    async ask(
        @Body(new ZodValidationPipe(AskAgent)) { messages }: AskAgent,
        @CurrentUser() user: NonNullable<AuthenticatedRequest["user"]>,
        @Res() response: Response,
    ): Promise<void> {
        const controller = new AbortController();
        // Nobody reads the answer anymore: it stops there.
        response.on("close", () => controller.abort());
        const events = await this.askAgent.execute({
            messages,
            visitor: hashOfDay(user.sub, VISITOR_SECRET),
            signal: controller.signal,
        });
        response.setHeader("Content-Type", "application/x-ndjson");
        response.setHeader("Cache-Control", "no-store, no-transform");
        response.flushHeaders();
        for await (const event of events) {
            response.write(`${JSON.stringify(event)}\n`);
        }
        response.end();
    }

    /** For the agent, while it answers a question: it has no other access. */
    @Post("query")
    @HttpCode(200)
    query(
        // Not `Authorization`: that one is for people.
        @Headers("x-agent-pass") token = "",
        @Body(new ZodValidationPipe(SqlQuery)) { sql }: SqlQuery,
    ): Promise<SqlRows> {
        return this.runQuery.execute({ token, sql });
    }
}
