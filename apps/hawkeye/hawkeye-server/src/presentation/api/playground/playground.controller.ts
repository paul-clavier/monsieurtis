import { EDGE_SECRET } from "@/app.constants";
import { RunPlaygroundQueryUseCase } from "@/domain/use-cases/query/run-playground-query.use-case";
import {
    SqlQuery,
    type SqlRows,
} from "@monsieurtis/hawkeye-interfaces/dto/agent.dto";
import { Body, Controller, HttpCode, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { ZodValidationPipe } from "nestjs-zod";
import { visitorOf } from "../visitor";

@Controller("playground")
export class PlaygroundController {
    constructor(private readonly runQuery: RunPlaygroundQueryUseCase) {}

    @Post("query")
    @HttpCode(200)
    query(
        @Body(new ZodValidationPipe(SqlQuery)) { sql }: SqlQuery,
        @Req() request: Request,
    ): Promise<SqlRows> {
        const visitor = visitorOf(request, EDGE_SECRET);
        return this.runQuery.execute({ visitor, sql });
    }
}
