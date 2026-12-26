/**
 * NestJS integration for the Ory stack.
 *
 * Authentication — `OidcModule.forRoot({ issuerUrl, clientId })` turns the
 * API into a resource server for its Hydra client: a global guard validates
 * `Authorization: Bearer <jwt>` offline against Hydra's JWKS and sets
 * `request.user.sub` to the Kratos identity ID. `@RequireAuth()` makes a route
 * sign-in only; `@CurrentUser()` injects the principal (or `null`).
 * `clientId` takes several clients, for an API that the `tis` CLI and the MCP
 * gateway call too; `appId` then refuses the users without access to the app.
 *
 * `@RequireScope("app:write")` and `@RequireRole("admin")` say what the token
 * must allow, and who the user must be: 403 otherwise. Roles come from Keto,
 * through the token (see Crocus's `/token-hook`).
 *
 * App access — `KetoAccessGuard` + `@RequireAppAccess('linlin')` query Keto
 * for `app:<id>#access@user:<sub>` and redirect to the Crocus denied page.
 */

export * from "./decorators/require-app-access.decorator";
export * from "./guards/keto-access.guard";
export * from "./oidc/auth.decorators";
export * from "./oidc/oidc-auth.guard";
export * from "./oidc/oidc.module";
export * from "./oidc/oidc.tokens";
export * from "./ory.module";
