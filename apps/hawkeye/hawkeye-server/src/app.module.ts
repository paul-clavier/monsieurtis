import { OidcModule } from "@monsieurtis/ory-nest";
import { Module } from "@nestjs/common";
import { APP_FILTER } from "@nestjs/core";
import { APP_ID, OIDC_ISSUER_URL } from "./app.constants";
import { HealthController } from "./presentation/api/health/health.controller";
import { RankingApiModule } from "./presentation/api/ranking/ranking.module";
import { DomainExceptionFilter } from "./presentation/errors/domain-exception.filter";

@Module({
    imports: [
        // Refuses who has no access to Hawkeye: see `infra/identity`.
        OidcModule.forRoot({
            issuerUrl: OIDC_ISSUER_URL,
            clientId: APP_ID,
            appId: APP_ID,
        }),
        RankingApiModule,
    ],
    controllers: [HealthController],
    providers: [{ provide: APP_FILTER, useClass: DomainExceptionFilter }],
})
export class AppModule {}
