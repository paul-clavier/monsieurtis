import {
    CanActivate,
    ExecutionContext,
    Inject,
    Injectable,
    Logger,
    UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";

import {
    InvalidAccessTokenError,
    type AccessTokenVerifier,
} from "@monsieurtis/ory";

import {
    ACCEPT_CLIENTS_KEY,
    REQUIRE_AUTH_KEY,
    type AuthenticatedRequest,
} from "./auth.decorators";
import { ACCESS_TOKEN_VERIFIER, DEFAULT_CLIENT_IDS } from "./oidc.tokens";

const BEARER = /^Bearer\s+(\S+)$/i;

/**
 * Global authentication guard (see {@link OidcModule}).
 *
 *   no Authorization header  → anonymous (`request.user` unset), unless the
 *                               route has `@RequireAuth()` → 401
 *   valid bearer token       → `request.user = { sub, clientId, scopes }`,
 *                               if the route accepts that client (the API's
 *                               own, or the ones `@AcceptClients()` names);
 *                               401 otherwise
 *   malformed/invalid token  → 401, even on public routes: the client must
 *                               refresh or drop its session rather than be
 *                               silently served anonymous data
 */
@Injectable()
export class OidcAuthGuard implements CanActivate {
    private readonly logger = new Logger(OidcAuthGuard.name);

    constructor(
        private readonly reflector: Reflector,
        @Inject(ACCESS_TOKEN_VERIFIER)
        private readonly verify: AccessTokenVerifier,
        @Inject(DEFAULT_CLIENT_IDS)
        private readonly defaultClientIds: readonly string[],
    ) {}

    async canActivate(context: ExecutionContext): Promise<boolean> {
        if (context.getType() !== "http") return true;
        const request = context
            .switchToHttp()
            .getRequest<AuthenticatedRequest>();

        const header = request.headers.authorization;
        if (header) {
            const token = BEARER.exec(header)?.[1];
            if (!token) {
                throw new UnauthorizedException(
                    "Malformed Authorization header",
                );
            }
            try {
                request.user = await this.verify(token);
            } catch (error) {
                if (error instanceof InvalidAccessTokenError) {
                    throw new UnauthorizedException(error.message);
                }
                // JWKS unreachable etc. — fail closed, but log it.
                this.logger.error(
                    `Access token verification failed: ${String(error)}`,
                );
                throw new UnauthorizedException(
                    "Could not verify access token",
                );
            }
        }

        const accepted =
            this.reflector.getAllAndOverride<string[] | undefined>(
                ACCEPT_CLIENTS_KEY,
                [context.getHandler(), context.getClass()],
            ) ?? this.defaultClientIds;
        if (request.user && !accepted.includes(request.user.clientId)) {
            throw new UnauthorizedException(
                "This token is not valid for this endpoint",
            );
        }

        const required = this.reflector.getAllAndOverride<boolean | undefined>(
            REQUIRE_AUTH_KEY,
            [context.getHandler(), context.getClass()],
        );
        if (required && !request.user) {
            throw new UnauthorizedException("Sign in required");
        }
        return true;
    }
}
