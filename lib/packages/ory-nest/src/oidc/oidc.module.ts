import { DynamicModule, Module, Provider } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";

import {
    createAccessTokenVerifier,
    type AccessTokenVerifierOptions,
} from "@monsieurtis/ory";

import { OidcAuthGuard } from "./oidc-auth.guard";
import { ACCESS_TOKEN_VERIFIER } from "./oidc.tokens";

export type OidcModuleOptions = AccessTokenVerifierOptions;

/**
 * Makes the API a resource server for one Hydra client.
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
