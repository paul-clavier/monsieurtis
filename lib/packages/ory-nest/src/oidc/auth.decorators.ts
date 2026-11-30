import {
    createParamDecorator,
    ExecutionContext,
    SetMetadata,
} from "@nestjs/common";

import type { AccessTokenPrincipal } from "@monsieurtis/ory";

export const REQUIRE_AUTH_KEY = "monsieurtis:require-auth";

export interface AuthenticatedRequest {
    headers: { authorization?: string };
    user?: AccessTokenPrincipal;
}

/** Route (or controller) requires a valid access token; 401 otherwise. */
export const RequireAuth = () => SetMetadata(REQUIRE_AUTH_KEY, true);

/** The principal of the current request, or `null` when anonymous. */
export const CurrentUser = createParamDecorator(
    (_data: unknown, context: ExecutionContext): AccessTokenPrincipal | null =>
        context.switchToHttp().getRequest<AuthenticatedRequest>().user ?? null,
);
