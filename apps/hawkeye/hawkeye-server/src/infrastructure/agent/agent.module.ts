import { AGENT_HEADERS, AGENT_URL } from "@/app.constants";
import { AGENT_CLIENT } from "@/domain/injection-tokens";
import { Module } from "@nestjs/common";
import { HttpAgentClient } from "./http-agent.client";

@Module({
    providers: [
        {
            provide: AGENT_CLIENT,
            useFactory: () => new HttpAgentClient(AGENT_URL, AGENT_HEADERS),
        },
    ],
    exports: [AGENT_CLIENT],
})
export class AgentModule {}
