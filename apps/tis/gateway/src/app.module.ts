import { OidcModule } from "@monsieurtis/ory-nest";
import { Module } from "@nestjs/common";
import { OIDC_CLIENT_ID, OIDC_ISSUER_URL } from "./app.constants";
import { HealthController } from "./presentation/health/health.controller";
import { McpModule } from "./presentation/mcp/mcp.module";

@Module({
    imports: [
        // No `appId`: the token says which apps it opens.
        OidcModule.forRoot({
            issuerUrl: OIDC_ISSUER_URL,
            clientId: OIDC_CLIENT_ID,
        }),
        McpModule,
    ],
    controllers: [HealthController],
})
export class AppModule {}
