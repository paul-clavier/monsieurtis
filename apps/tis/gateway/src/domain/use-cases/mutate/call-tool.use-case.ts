import type { ApiAnswer, AppApiClient } from "@/domain/app/app-api.client";
import { APP_API_CLIENT } from "@/domain/injection-tokens";
import { canUse } from "@/domain/tool/tool-access";
import { buildRequest } from "@/domain/tool/tool-request";
import type { Caller } from "@/domain/tool/tool.entity";
import { ToolNotFoundError } from "@/domain/tool/tool.error";
import { ToolService } from "@/domain/tool/tool.service";
import { Inject, Injectable } from "@nestjs/common";
import type { UseCase } from "../use-case";

interface CallToolPort {
    caller: Caller;
    name: string;
    args: Record<string, unknown>;
}

/** Makes the API call behind a tool, as the caller. */
@Injectable()
export class CallToolUseCase implements UseCase<CallToolPort, ApiAnswer> {
    constructor(
        private readonly toolService: ToolService,
        @Inject(APP_API_CLIENT) private readonly api: AppApiClient,
    ) {}

    async execute({ caller, name, args }: CallToolPort): Promise<ApiAnswer> {
        const tool = (await this.toolService.getAll())
            .flatMap(({ tools }) => tools)
            .find((candidate) => candidate.name === name);
        if (!tool || !canUse(caller, tool)) throw new ToolNotFoundError(name);
        return this.api.call(
            tool.app,
            buildRequest(tool, args),
            caller.accessToken,
        );
    }
}
