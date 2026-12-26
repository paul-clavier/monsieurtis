import { OidcClient, useAuth } from "@monsieurtis/ory-react";

/**
 * Sign-in through Crocus (the MonsieurTis SSO): Linlin is the public Hydra
 * client `linlin`, so the browser runs the authorization code + PKCE flow and
 * sends the access token to the API as `Authorization: Bearer`.
 *
 * Signing in is optional — anonymous visitors browse public setups.
 */
export const oidc = new OidcClient({
    issuerUrl:
        import.meta.env.VITE_OIDC_ISSUER_URL ?? "https://oauth.monsieurtis.com",
    clientId: import.meta.env.VITE_OIDC_CLIENT_ID ?? "linlin",
    redirectUri: `${window.location.origin}/auth/callback`,
    // Listed for this client in `infra/identity/variables.tf`.
    scope: "openid offline_access profile email linlin:read linlin:write linlin:catalog",
});

/**
 * Whether to show what edits or deletes the shared tags and ingredients. The
 * API is what refuses it to the others.
 */
export const useCanEditCatalog = (): boolean =>
    useAuth().user?.roles.includes("admin") ?? false;
