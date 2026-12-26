import { OidcClient } from "@monsieurtis/ory-react";

/** Sign-in through Crocus. Nothing here is readable without it. */
export const oidc = new OidcClient({
    issuerUrl:
        import.meta.env.VITE_OIDC_ISSUER_URL ?? "https://oauth.monsieurtis.com",
    clientId: "hawkeye",
    redirectUri: `${window.location.origin}/auth/callback`,
    // Listed for this client in `infra/identity/variables.tf`.
    scope: "openid offline_access profile email hawkeye:read",
});
