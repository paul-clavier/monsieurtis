import { DynamicModule, Module, Provider } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";

import {
    createAccessTokenVerifier,
    type AccessTokenVerifierOptions,
} from "@monsieurtis/ory";

import { OidcAuthGuard } from "./oidc-auth.guard";
import { ACCESS_TOKEN_VERIFIER, APP_ID } from "./oidc.tokens";

export interface OidcModuleOptions extends Omit<
    AccessTokenVerifierOptions,
    "clientId"
> {
    /**
     * The API's own OAuth client, or clients: their tokens are accepted on
     * every route. `@RequireScope()` then tells what each may do.
     */
    clientId: string | readonly string[];
    /**
     * The app this API is part of, e.g. `linlin`. A signed-in user without
     * access to it gets a 403: some clients (the `tis` CLI) cover more apps
     * than their user has. `@RequireRole()` reads their roles in it.
     */
    appId?: string;
}

/**
 * Makes the API a resource server for one or more Hydra clients.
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
                useValue: createAccessTokenVerifier(options),
            },
            { provide: APP_ID, useValue: options.appId ?? null },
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
