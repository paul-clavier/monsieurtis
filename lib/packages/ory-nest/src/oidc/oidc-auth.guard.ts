import {
    CanActivate,
    ExecutionContext,
    ForbiddenException,
    HttpStatus,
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
    REQUIRE_AUTH_KEY,
    REQUIRE_ROLE_KEY,
    REQUIRE_SCOPE_KEY,
    type AuthenticatedRequest,
} from "./auth.decorators";
import { ACCESS_TOKEN_VERIFIER, APP_ID } from "./oidc.tokens";

const forbidden = (code: string, message: string) =>
    new ForbiddenException({ statusCode: HttpStatus.FORBIDDEN, code, message });

const BEARER = /^Bearer\s+(\S+)$/i;

/**
 * Global authentication guard (see {@link OidcModule}).
 *
 *   no Authorization header  → anonymous (`request.user` unset), unless the
 *                               route has `@RequireAuth()` → 401
 *   valid bearer token       → `request.user = { sub, clientId, scopes }`
 *   malformed/invalid token  → 401, even on public routes: the client must
 *                               refresh or drop its session rather than be
 *                               silently served anonymous data
 *   user without access to the app (`appId` of the module), or
 *   token without the scope of `@RequireScope()`, or user without the role of
 *   `@RequireRole()`         → 403: signing in again as is changes nothing
 */
@Injectable()
export class OidcAuthGuard implements CanActivate {
    private readonly logger = new Logger(OidcAuthGuard.name);

    constructor(
        private readonly reflector: Reflector,
        @Inject(ACCESS_TOKEN_VERIFIER)
        private readonly verify: AccessTokenVerifier,
        @Inject(APP_ID)
        private readonly appId: string | null,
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

        const need = <T>(key: string) =>
            this.reflector.getAllAndOverride<T | undefined>(key, [
                context.getHandler(),
                context.getClass(),
            ]);
        if (!request.user) {
            if (need<boolean>(REQUIRE_AUTH_KEY)) {
                throw new UnauthorizedException("Sign in required");
            }
            return true;
        }
        const roles = this.appId
            ? request.user.apps.get(this.appId)
            : undefined;
        if (this.appId && !roles) {
            throw forbidden(
                "AppAccessRequired",
                `Your account has no access to ${this.appId}`,
            );
        }
        const scope = need<string>(REQUIRE_SCOPE_KEY);
        if (scope && !request.user.scopes.includes(scope)) {
            throw forbidden(
                "InsufficientScope",
                `This needs the permission ${scope}, which this sign-in didn't get`,
            );
        }
        const role = need<string>(REQUIRE_ROLE_KEY);
        if (role && !roles?.includes(role)) {
            throw forbidden("RoleRequired", `This needs the role ${role}`);
        }
        return true;
    }
}
