import { OidcModule } from "@monsieurtis/ory-nest";
import { Module } from "@nestjs/common";
import { APP_FILTER } from "@nestjs/core";
import { APP_ID, OIDC_ISSUER_URL } from "./app.constants";
import { AgentApiModule } from "./presentation/api/agent/agent.module";
import { DatasetApiModule } from "./presentation/api/dataset/dataset.module";
import { HealthController } from "./presentation/api/health/health.controller";
import { PageApiModule } from "./presentation/api/page/page.module";
import { PalmaresApiModule } from "./presentation/api/palmares/palmares.module";
import { PlaygroundApiModule } from "./presentation/api/playground/playground.module";
import { RankingApiModule } from "./presentation/api/ranking/ranking.module";
import { RecordApiModule } from "./presentation/api/record/record.module";
import { DomainExceptionFilter } from "./presentation/errors/domain-exception.filter";

@Module({
    imports: [
        // Everything is open, but the routes with `@RequireAuth()`.
        OidcModule.forRoot({
            issuerUrl: OIDC_ISSUER_URL,
            clientId: APP_ID,
            appId: APP_ID,
        }),
        AgentApiModule,
        PlaygroundApiModule,
        RankingApiModule,
        DatasetApiModule,
        RecordApiModule,
        PalmaresApiModule,
        PageApiModule,
    ],
    controllers: [HealthController],
    providers: [{ provide: APP_FILTER, useClass: DomainExceptionFilter }],
})
export class AppModule {}
