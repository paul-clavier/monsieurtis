/**
 * React integration for the Ory stack.
 *
 *   - `OidcClient` + `<AuthProvider>` / `useAuth()` : SPA sign-in against
 *     Hydra (authorization code + PKCE) for apps registered as public clients.
 *   - `<RequireAppAccess>` : TanStack Start render guard acting on a Keto
 *     check made server-side.
 *
 * Authorization is always enforced server-side — never trust the client.
 */

export * from "./auth-provider";
export * from "./oidc-client";
export * from "./RequireAppAccess";
