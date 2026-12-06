import {
    createParamDecorator,
    ExecutionContext,
    SetMetadata,
} from "@nestjs/common";

import type { AccessTokenPrincipal } from "@monsieurtis/ory";

export const REQUIRE_AUTH_KEY = "monsieurtis:require-auth";
export const ACCEPT_CLIENTS_KEY = "monsieurtis:accept-clients";

export interface AuthenticatedRequest {
    headers: { authorization?: string };
    user?: AccessTokenPrincipal;
}

/** Route (or controller) requires a valid access token; 401 otherwise. */
export const RequireAuth = () => SetMetadata(REQUIRE_AUTH_KEY, true);

/**
 * Route (or controller) accepts tokens from these OAuth clients instead of
 * the API's own `clientId`, e.g. an MCP endpoint its MCP client signs in to.
 * Each one must be listed in `OidcModule.forRoot({ routeClientIds })`.
 */
export const AcceptClients = (...clientIds: string[]) =>
    SetMetadata(ACCEPT_CLIENTS_KEY, clientIds);

/** The principal of the current request, or `null` when anonymous. */
export const CurrentUser = createParamDecorator(
    (_data: unknown, context: ExecutionContext): AccessTokenPrincipal | null =>
        context.switchToHttp().getRequest<AuthenticatedRequest>().user ?? null,
);
