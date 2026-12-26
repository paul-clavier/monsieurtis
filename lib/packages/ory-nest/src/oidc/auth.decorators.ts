import {
    applyDecorators,
    createParamDecorator,
    ExecutionContext,
    SetMetadata,
} from "@nestjs/common";

import type { AccessTokenPrincipal, AppRole } from "@monsieurtis/ory";

export const REQUIRE_AUTH_KEY = "monsieurtis:require-auth";
export const REQUIRE_SCOPE_KEY = "monsieurtis:require-scope";
export const REQUIRE_ROLE_KEY = "monsieurtis:require-role";

export interface AuthenticatedRequest {
    headers: { authorization?: string };
    user?: AccessTokenPrincipal;
}

/** Route (or controller) requires a valid access token; 401 otherwise. */
export const RequireAuth = () => SetMetadata(REQUIRE_AUTH_KEY, true);

/**
 * What the token must allow: 403 for a token without this scope. A route that
 * is open to anonymous requests stays so; add `@RequireAuth()` to close it.
 */
export const RequireScope = (scope: string) =>
    SetMetadata(REQUIRE_SCOPE_KEY, scope);

/** What the user must be in the app: 403 without this role. Closes the route. */
export const RequireRole = (role: AppRole) =>
    applyDecorators(RequireAuth(), SetMetadata(REQUIRE_ROLE_KEY, role));

/** The principal of the current request, or `null` when anonymous. */
export const CurrentUser = createParamDecorator(
    (_data: unknown, context: ExecutionContext): AccessTokenPrincipal | null =>
        context.switchToHttp().getRequest<AuthenticatedRequest>().user ?? null,
);
