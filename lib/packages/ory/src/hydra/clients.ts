import { HydraClient } from "../types";

/**
 * Hydra admin helpers. Used by:
 *   - Crocus consent handler (`getLoginRequest`, `acceptLoginRequest`,
 *     `getConsentRequest`, `acceptConsentRequest`)
 *   - Crocus logout handler (`getLogoutRequest`, `acceptLogoutRequest`) for
 *     RP-initiated logout via `{issuer}/oauth2/sessions/logout`
 *   - Crocus admin UI (`listClients` to populate the per-user grant matrix)
 */
export interface HydraAdminClient {
    adminUrl: string;
    fetch?: typeof fetch;
}

const hydra = (client: HydraAdminClient) => client.fetch ?? fetch;

export interface OAuth2LoginRequest {
    challenge: string;
    client: HydraClient;
    requested_scope: string[];
    subject: string;
    skip: boolean;
}

export interface OAuth2ConsentRequest {
    challenge: string;
    client: HydraClient;
    requested_scope: string[];
    subject: string;
    skip: boolean;
}

export interface OAuth2LogoutRequest {
    challenge: string;
    /** Hydra subject (Kratos identity ID) being logged out. */
    subject: string;
    /** Hydra login session ID. */
    sid?: string;
    request_url?: string;
    /** True when an OAuth client started the logout (`/oauth2/sessions/logout`). */
    rp_initiated?: boolean;
    /** The client that started the logout, when RP-initiated. */
    client?: HydraClient | null;
}

export interface CompletedRequest {
    redirect_to: string;
}

/** `null` when the challenge is unknown (404), or already used (410). */
export const getLoginRequest = async (
    client: HydraAdminClient,
    loginChallenge: string,
): Promise<OAuth2LoginRequest | null> => {
    const res = await hydra(client)(
        `${client.adminUrl}/admin/oauth2/auth/requests/login?login_challenge=${encodeURIComponent(loginChallenge)}`,
    );
    if (res.status === 404 || res.status === 410) return null;
    if (!res.ok) throw new Error(`getLoginRequest failed (${res.status})`);
    return (await res.json()) as OAuth2LoginRequest;
};

export const acceptLoginRequest = async (
    client: HydraAdminClient,
    loginChallenge: string,
    body: { subject: string; remember?: boolean; remember_for?: number },
): Promise<CompletedRequest> => {
    const res = await hydra(client)(
        `${client.adminUrl}/admin/oauth2/auth/requests/login/accept?login_challenge=${encodeURIComponent(loginChallenge)}`,
        {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
        },
    );
    if (!res.ok) throw new Error(`acceptLoginRequest failed (${res.status})`);
    return (await res.json()) as CompletedRequest;
};

export const getConsentRequest = async (
    client: HydraAdminClient,
    consentChallenge: string,
): Promise<OAuth2ConsentRequest> => {
    const res = await hydra(client)(
        `${client.adminUrl}/admin/oauth2/auth/requests/consent?consent_challenge=${encodeURIComponent(consentChallenge)}`,
    );
    if (!res.ok) throw new Error(`getConsentRequest failed (${res.status})`);
    return (await res.json()) as OAuth2ConsentRequest;
};

export const acceptConsentRequest = async (
    client: HydraAdminClient,
    consentChallenge: string,
    body: {
        grant_scope: string[];
        grant_access_token_audience?: string[];
        session?: {
            id_token?: Record<string, unknown>;
            access_token?: Record<string, unknown>;
        };
        remember?: boolean;
        remember_for?: number;
    },
): Promise<CompletedRequest> => {
    const res = await hydra(client)(
        `${client.adminUrl}/admin/oauth2/auth/requests/consent/accept?consent_challenge=${encodeURIComponent(consentChallenge)}`,
        {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
        },
    );
    if (!res.ok) throw new Error(`acceptConsentRequest failed (${res.status})`);
    return (await res.json()) as CompletedRequest;
};

export const getLogoutRequest = async (
    client: HydraAdminClient,
    logoutChallenge: string,
): Promise<OAuth2LogoutRequest> => {
    const res = await hydra(client)(
        `${client.adminUrl}/admin/oauth2/auth/requests/logout?logout_challenge=${encodeURIComponent(logoutChallenge)}`,
    );
    if (!res.ok) throw new Error(`getLogoutRequest failed (${res.status})`);
    return (await res.json()) as OAuth2LogoutRequest;
};

/**
 * Accepting ends the user's Hydra login session (and revokes the consent
 * sessions tied to it). The returned `redirect_to` finishes the flow at
 * Hydra, which then sends the browser to the client's
 * `post_logout_redirect_uri` (or Hydra's default post-logout page).
 */
export const acceptLogoutRequest = async (
    client: HydraAdminClient,
    logoutChallenge: string,
): Promise<CompletedRequest> => {
    const res = await hydra(client)(
        `${client.adminUrl}/admin/oauth2/auth/requests/logout/accept?logout_challenge=${encodeURIComponent(logoutChallenge)}`,
        { method: "PUT" },
    );
    if (!res.ok) throw new Error(`acceptLogoutRequest failed (${res.status})`);
    return (await res.json()) as CompletedRequest;
};

export const listClients = async (
    client: HydraAdminClient,
): Promise<HydraClient[]> => {
    const res = await hydra(client)(`${client.adminUrl}/admin/clients`);
    if (!res.ok) throw new Error(`listClients failed (${res.status})`);
    return (await res.json()) as HydraClient[];
};
