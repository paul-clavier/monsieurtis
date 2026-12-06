import { OidcModule } from "@monsieurtis/ory-nest";
import { Module } from "@nestjs/common";
import { APP_FILTER } from "@nestjs/core";
import {
    OIDC_CLIENT_ID,
    OIDC_ISSUER_URL,
    OIDC_MCP_CLIENT_ID,
} from "./app.constants";
import { AppController } from "./app.controller";
import { AppService } from "./app.service";
import { IngredientApiModule } from "./presentation/api/ingredient/ingredient.module";
import { SetupPhotoApiModule } from "./presentation/api/setup-photo/setup-photo.module";
import { SetupViewApiModule } from "./presentation/api/setup-view/setup-view.module";
import { SetupApiModule } from "./presentation/api/setup/setup.module";
import { TagApiModule } from "./presentation/api/tag/tag.module";
import { TambouilleApiModule } from "./presentation/api/tambouille/tambouille.module";
import { DomainExceptionFilter } from "./presentation/errors/domain-exception.filter";
import { McpModule } from "./presentation/mcp/mcp.module";

@Module({
    imports: [
        // Global guard: validates `Authorization: Bearer` access tokens.
        OidcModule.forRoot({
            issuerUrl: OIDC_ISSUER_URL,
            clientId: OIDC_CLIENT_ID,
            // Accepted on `/api/mcp` only (`@AcceptClients`).
            routeClientIds: [OIDC_MCP_CLIENT_ID],
        }),
        IngredientApiModule,
        SetupApiModule,
        SetupPhotoApiModule,
        SetupViewApiModule,
        TagApiModule,
        TambouilleApiModule,
        McpModule,
    ],
    controllers: [AppController],
    providers: [
        AppService,
        { provide: APP_FILTER, useClass: DomainExceptionFilter },
    ],
})
export class AppModule {}
