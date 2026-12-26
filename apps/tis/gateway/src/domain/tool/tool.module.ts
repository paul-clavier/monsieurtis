import { APPS as APP_LIST } from "@/app.constants";
import { APPS } from "@/domain/injection-tokens";
import { AppApiModule } from "@/infrastructure/app-api/app-api.module";
import { Module } from "@nestjs/common";
import { CallToolUseCase } from "../use-cases/mutate/call-tool.use-case";
import { FetchToolsUseCase } from "../use-cases/query/fetch-tools.use-case";
import { ToolService } from "./tool.service";

const USE_CASES = [FetchToolsUseCase, CallToolUseCase];

@Module({
    imports: [AppApiModule],
    providers: [
        { provide: APPS, useValue: APP_LIST },
        ToolService,
        ...USE_CASES,
    ],
    exports: USE_CASES,
})
export class ToolDomainModule {}
