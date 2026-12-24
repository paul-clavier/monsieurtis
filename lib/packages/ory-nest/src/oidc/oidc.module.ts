import { DynamicModule, Module, Provider } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";

import {
    createAccessTokenVerifier,
    type AccessTokenVerifierOptions,
} from "@monsieurtis/ory";

import { OidcAuthGuard } from "./oidc-auth.guard";
import { ACCESS_TOKEN_VERIFIER, DEFAULT_CLIENT_IDS } from "./oidc.tokens";

export interface OidcModuleOptions extends Omit<
    AccessTokenVerifierOptions,
    "clientId"
> {
    /** The API's own OAuth client: its tokens are accepted on every route. */
    clientId: string;
    /**
     * Other clients, whose tokens are accepted only on the routes that name
     * them with `@AcceptClients()` (and not on the others).
     */
    routeClientIds?: readonly string[];
}

/**
 * Makes the API a resource server for its Hydra client, and optionally for
 * other clients on the routes marked `@AcceptClients()`.
 *
 * Registers {@link OidcAuthGuard} globally: every request carrying
 * `Authorization: Bearer <jwt>` gets `request.user` populated, requests
 * without a token stay anonymous, and an invalid token is a 401. Routes opt
 * into "must be signed in" with `@RequireAuth()`.
 */
@Module({})
export class OidcModule {
    static forRoot(options: OidcModuleOptions): DynamicModule {
        const providers: Provider[] = [
            {
                provide: ACCESS_TOKEN_VERIFIER,
                useValue: createAccessTokenVerifier({
                    ...options,
                    clientId: [
                        options.clientId,
                        ...(options.routeClientIds ?? []),
                    ],
                }),
            },
            { provide: DEFAULT_CLIENT_IDS, useValue: [options.clientId] },
            { provide: APP_GUARD, useClass: OidcAuthGuard },
        ];
        return {
            module: OidcModule,
            providers,
            exports: [ACCESS_TOKEN_VERIFIER],
            global: true,
        };
    }
}
