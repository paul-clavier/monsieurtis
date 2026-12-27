import { AgentDomainModule } from "@/domain/agent/agent.module";
import { Module } from "@nestjs/common";
import { AgentController } from "./agent.controller";

@Module({
    imports: [AgentDomainModule],
    controllers: [AgentController],
})
export class AgentApiModule {}
