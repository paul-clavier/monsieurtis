import { AgentModule } from "@/infrastructure/agent/agent.module";
import { RepositoriesModule } from "@/infrastructure/postgres/repositories.module";
import { SqlReaderModule } from "@/infrastructure/postgres/sql-reader.module";
import { Module } from "@nestjs/common";
import { AskAgentUseCase } from "../use-cases/mutate/ask-agent.use-case";
import { RunAgentQueryUseCase } from "../use-cases/query/run-agent-query.use-case";

const USE_CASES = [AskAgentUseCase, RunAgentQueryUseCase];

@Module({
    imports: [AgentModule, RepositoriesModule, SqlReaderModule],
    providers: USE_CASES,
    exports: USE_CASES,
})
export class AgentDomainModule {}
