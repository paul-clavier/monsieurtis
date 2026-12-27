import { VISITOR_SECRET } from "@/app.constants";
import { RunPlaygroundQueryUseCase } from "@/domain/use-cases/query/run-playground-query.use-case";
import {
    SqlQuery,
    type SqlRows,
} from "@monsieurtis/hawkeye-interfaces/dto/agent.dto";
import {
    type AuthenticatedRequest,
    CurrentUser,
    RequireAuth,
} from "@monsieurtis/ory-nest";
import { Body, Controller, HttpCode, Post } from "@nestjs/common";
import { ZodValidationPipe } from "nestjs-zod";
import { hashOfDay } from "../visitor";

@Controller("playground")
export class PlaygroundController {
    constructor(private readonly runQuery: RunPlaygroundQueryUseCase) {}

    @Post("query")
    @HttpCode(200)
    @RequireAuth()
    query(
        @Body(new ZodValidationPipe(SqlQuery)) { sql }: SqlQuery,
        @CurrentUser() user: NonNullable<AuthenticatedRequest["user"]>,
    ): Promise<SqlRows> {
        const visitor = hashOfDay(user.sub, VISITOR_SECRET);
        return this.runQuery.execute({ visitor, sql });
    }
}
