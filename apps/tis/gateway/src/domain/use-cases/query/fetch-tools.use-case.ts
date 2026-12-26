import { canUse } from "@/domain/tool/tool-access";
import type { Caller, Tool } from "@/domain/tool/tool.entity";
import { ToolService } from "@/domain/tool/tool.service";
import { Injectable } from "@nestjs/common";
import type { UseCase } from "../use-case";

interface FetchToolsPort {
    caller: Caller;
}

interface FetchToolsResult {
    tools: Tool[];
    /** How to use them, one text per app. */
    instructions: string[];
}

/** The tools of every app that the caller can use. */
@Injectable()
export class FetchToolsUseCase implements UseCase<
    FetchToolsPort,
    FetchToolsResult
> {
    constructor(private readonly toolService: ToolService) {}

    async execute({ caller }: FetchToolsPort): Promise<FetchToolsResult> {
        const apps = (await this.toolService.getAll())
            .map((app) => ({
                ...app,
                tools: app.tools.filter((tool) => canUse(caller, tool)),
            }))
            .filter(({ tools }) => tools.length > 0);
        return {
            tools: apps.flatMap(({ tools }) => tools),
            instructions: apps.flatMap(
                ({ instructions }) => instructions ?? [],
            ),
        };
    }
}
