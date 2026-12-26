/**
 * Browser OIDC client for SPAs registered in Hydra as `type = "public"`
 * (`token_endpoint_auth_method = none`): authorization code flow + PKCE (S256).
 *
 *   login()          → redirect to `{issuer}/oauth2/auth`; Hydra hands off to
 *                      Crocus for login + the Keto consent gate.
 *   handleCallback() → on `/auth/callback`, verify `state`, exchange the code
 *                      for tokens, check the id_token `nonce`.
 *   getAccessToken() → a valid access token, refreshed with the refresh token
 *                      when close to expiry; `null` when signed out.
 *   logout()         → revoke the refresh token and forget the session locally.
 *   logoutEverywhere() → `logout()`, then RP-initiated logout at Hydra: Crocus
 *                      ends the SSO session (Hydra + Kratos) and Hydra sends
 *                      the browser back to `postLogoutRedirectUri`.
 *
 * Tokens live in `localStorage` so a reload keeps the session. Hydra rotates
 * refresh tokens and treats reuse of an old one as theft (revoking the whole
 * chain), so refreshes are serialised across tabs with the Web Locks API and
 * the latest tokens are always re-read from storage inside the lock.
 *
 * The id_token is decoded for display only (email, name). Authorization
 * decisions are never taken from it — the API validates the access token.
 */

export interface OidcClientOptions {
    /** OIDC issuer, e.g. `https://oauth.monsieurtis.com`. */
    issuerUrl: string;
    /** Hydra client id, e.g. `linlin`. */
    clientId: string;
    /** Must be registered in the client's `redirect_uris`. */
    redirectUri: string;
    /**
     * Where Hydra returns the browser after `logoutEverywhere()`. Must be
     * registered in the client's `post_logout_redirect_uris`. Defaults to
     * `{origin}/`.
     */
    postLogoutRedirectUri?: string;
    /** Defaults to `openid offline_access profile email`. */
    scope?: string;
    /** Namespace for storage keys. Defaults to `oidc:<clientId>`. */
    storageKey?: string;
}

export interface OidcUser {
    /** Kratos identity ID. */
    sub: string;
    email: string | null;
    name: string | null;
    /**
     * What they are in the app, e.g. `admin`: to hide what the API would
     * refuse. The API checks it by itself.
     */
    roles: string[];
}

interface StoredTokens {
    accessToken: string;
    refreshToken: string | null;
    idToken: string | null;
    /** Epoch milliseconds. */
    expiresAt: number;
}

interface PendingLogin {
    state: string;
    nonce: string;
    verifier: string;
    returnTo: string;
}

interface TokenResponse {
    access_token: string;
    refresh_token?: string;
    id_token?: string;
    expires_in: number;
}

export class OidcError extends Error {
    constructor(
        public readonly code: string,
        message: string,
        /** HTTP status, when the answer came from Hydra. */
        public readonly status?: number,
    ) {
        super(message);
        this.name = "OidcError";
    }
}

/** Refresh this long before expiry so in-flight requests don't race it. */
const EXPIRY_MARGIN_MS = 60_000;

const base64Url = (bytes: Uint8Array): string =>
    btoa(String.fromCharCode(...bytes))
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "");

const randomString = (byteLength = 32): string =>
    base64Url(crypto.getRandomValues(new Uint8Array(byteLength)));

const s256 = async (value: string): Promise<string> =>
    base64Url(
        new Uint8Array(
            await crypto.subtle.digest(
                "SHA-256",
                new TextEncoder().encode(value),
            ),
        ),
    );

const decodeJwtClaims = (jwt: string): Record<string, unknown> => {
    const payload = jwt.split(".")[1];
    if (!payload) return {};
    const json = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    const bytes = Uint8Array.from(json, (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes)) as Record<
        string,
        unknown
    >;
};

const stringClaim = (value: unknown): string | null =>
    typeof value === "string" && value.length > 0 ? value : null;

const stringsClaim = (value: unknown): string[] =>
    Array.isArray(value)
        ? value.filter((item): item is string => typeof item === "string")
        : [];

const nameClaim = (value: unknown): string | null => {
    if (typeof value === "string") return value || null;
    if (value && typeof value === "object") {
        const { first, last } = value as { first?: unknown; last?: unknown };
        const full = [first, last]
            .filter((part): part is string => typeof part === "string")
            .join(" ")
            .trim();
        return full || null;
    }
    return null;
};

/** Only same-origin relative paths are valid post-login destinations. */
const safeReturnTo = (value: string | undefined): string =>
    value && value.startsWith("/") && !value.startsWith("//") ? value : "/";

export class OidcClient {
    private readonly issuer: string;
    private readonly scope: string;
    private readonly tokensKey: string;
    private readonly pendingKey: string;
    private readonly listeners = new Set<() => void>();
    private refreshing: Promise<StoredTokens | null> | null = null;
    private cachedUser: {
        accessToken: string | null;
        user: OidcUser | null;
    } = { accessToken: null, user: null };

    constructor(private readonly options: OidcClientOptions) {
        this.issuer = options.issuerUrl.replace(/\/+$/, "");
        this.scope = options.scope ?? "openid offline_access profile email";
        const prefix = options.storageKey ?? `oidc:${options.clientId}`;
        this.tokensKey = `${prefix}:tokens`;
        this.pendingKey = `${prefix}:pending`;

        if (typeof window !== "undefined") {
            this.dropOutdatedSession();
            // Another tab logged in, refreshed or logged out.
            window.addEventListener("storage", (event) => {
                if (event.key === this.tokensKey) this.emit();
            });
        }
    }

    // ---- session state ---------------------------------------------------

    subscribe = (listener: () => void): (() => void) => {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    };

    /** Stable snapshot for `useSyncExternalStore`. */
    getUser = (): OidcUser | null => {
        const tokens = this.readTokens();
        if (!tokens) {
            this.cachedUser = { accessToken: null, user: null };
            return null;
        }
        const { accessToken, idToken } = tokens;
        if (
            this.cachedUser.user &&
            this.cachedUser.accessToken === accessToken
        ) {
            return this.cachedUser.user;
        }
        const access = decodeJwtClaims(accessToken);
        const id = idToken ? decodeJwtClaims(idToken) : {};
        const ext = access.ext as
            | { apps?: Record<string, unknown> }
            | undefined;
        const user: OidcUser = {
            sub: stringClaim(access.sub) ?? stringClaim(id.sub) ?? "",
            email: stringClaim(id.email),
            name: nameClaim(id.name),
            roles: stringsClaim(ext?.apps?.[this.options.clientId]),
        };
        this.cachedUser = { accessToken, user };
        return user;
    };

    isAuthenticated = (): boolean => this.readTokens() !== null;

    // ---- flows -----------------------------------------------------------

    async login(returnTo?: string): Promise<never> {
        const pending: PendingLogin = {
            state: randomString(),
            nonce: randomString(),
            verifier: randomString(48),
            returnTo: safeReturnTo(returnTo),
        };
        sessionStorage.setItem(this.pendingKey, JSON.stringify(pending));

        const params = new URLSearchParams({
            response_type: "code",
            client_id: this.options.clientId,
            redirect_uri: this.options.redirectUri,
            scope: this.scope,
            state: pending.state,
            nonce: pending.nonce,
            code_challenge: await s256(pending.verifier),
            code_challenge_method: "S256",
        });
        window.location.assign(`${this.issuer}/oauth2/auth?${params}`);
        // The page is navigating away.
        return new Promise<never>(() => {});
    }

    /**
     * Completes the redirect leg. Returns the path to send the user back to.
     * Throws `OidcError` when the callback is invalid or the user declined.
     */
    async handleCallback(url: string = window.location.href): Promise<string> {
        const params = new URL(url).searchParams;
        const raw = sessionStorage.getItem(this.pendingKey);
        sessionStorage.removeItem(this.pendingKey);

        const error = params.get("error");
        if (error) {
            throw new OidcError(
                error,
                params.get("error_description") ?? "Sign-in was cancelled",
            );
        }
        if (!raw) {
            throw new OidcError(
                "no_pending_login",
                "This sign-in link has expired, please try again",
            );
        }
        const pending = JSON.parse(raw) as PendingLogin;
        const code = params.get("code");
        if (!code || params.get("state") !== pending.state) {
            throw new OidcError(
                "invalid_state",
                "Sign-in could not be verified",
            );
        }

        const tokens = await this.tokenRequest({
            grant_type: "authorization_code",
            code,
            redirect_uri: this.options.redirectUri,
            code_verifier: pending.verifier,
        });
        if (
            tokens.idToken &&
            decodeJwtClaims(tokens.idToken).nonce !== pending.nonce
        ) {
            throw new OidcError(
                "invalid_nonce",
                "Sign-in could not be verified",
            );
        }

        this.writeTokens(tokens);
        return pending.returnTo;
    }

    /** A usable access token, refreshing it if needed; `null` if signed out. */
    async getAccessToken(): Promise<string | null> {
        const tokens = this.readTokens();
        if (!tokens) return null;
        if (tokens.expiresAt - EXPIRY_MARGIN_MS > Date.now()) {
            return tokens.accessToken;
        }
        const refreshed = await this.refresh(tokens.accessToken);
        return refreshed?.accessToken ?? null;
    }

    /**
     * Force a refresh after the API rejected `rejectedToken` (e.g. revoked
     * upstream). Returns the new token, or `null` (session dropped).
     */
    async refreshAfterRejection(rejectedToken: string): Promise<string | null> {
        const refreshed = await this.refresh(rejectedToken);
        return refreshed?.accessToken ?? null;
    }

    /** Signs out of this app (the SSO session at Crocus is left alone). */
    async logout(): Promise<void> {
        const tokens = this.readTokens();
        this.clearTokens();
        if (tokens?.refreshToken) {
            await fetch(`${this.issuer}/oauth2/revoke`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/x-www-form-urlencoded",
                },
                body: new URLSearchParams({
                    token: tokens.refreshToken,
                    token_type_hint: "refresh_token",
                    client_id: this.options.clientId,
                }),
            }).catch(() => undefined);
        }
    }

    /**
     * Signs out of the whole SSO: this app, Crocus and every app relying on
     * the same Hydra/Kratos session. Navigates away; never resolves.
     *
     * Hydra only honours `post_logout_redirect_uri` together with an
     * `id_token_hint`; without an id_token the user ends on Hydra's default
     * post-logout page instead of coming back here.
     */
    async logoutEverywhere(): Promise<never> {
        const idToken = this.readTokens()?.idToken ?? null;
        await this.logout();

        const params = new URLSearchParams();
        if (idToken) {
            params.set("id_token_hint", idToken);
            params.set(
                "post_logout_redirect_uri",
                this.options.postLogoutRedirectUri ??
                    `${window.location.origin}/`,
            );
        }
        const query = params.toString() ? `?${params}` : "";
        window.location.assign(`${this.issuer}/oauth2/sessions/logout${query}`);
        // The page is navigating away.
        return new Promise<never>(() => {});
    }

    // ---- internals -------------------------------------------------------

    /**
     * A renewed token keeps the scopes of the sign-in it comes from. When the
     * app asks for more than it did then, only a new sign-in gets them.
     */
    private dropOutdatedSession() {
        const tokens = this.readTokens();
        if (!tokens) return;
        const granted = stringsClaim(decodeJwtClaims(tokens.accessToken).scp);
        const missing = this.scope
            .split(" ")
            .some((scope) => !granted.includes(scope));
        if (missing) this.clearTokens();
    }

    private refresh(staleAccessToken: string): Promise<StoredTokens | null> {
        this.refreshing ??= this.withLock(async () => {
            // Another tab may have refreshed while we waited for the lock.
            const current = this.readTokens();
            if (!current) return null;
            if (
                current.accessToken !== staleAccessToken &&
                current.expiresAt - EXPIRY_MARGIN_MS > Date.now()
            ) {
                return current;
            }
            if (!current.refreshToken) {
                this.clearTokens();
                return null;
            }
            try {
                const next = await this.tokenRequest({
                    grant_type: "refresh_token",
                    refresh_token: current.refreshToken,
                });
                const merged: StoredTokens = {
                    ...next,
                    refreshToken: next.refreshToken ?? current.refreshToken,
                    idToken: next.idToken ?? current.idToken,
                };
                this.writeTokens(merged);
                return merged;
            } catch (error) {
                // Only an explicit rejection from Hydra ends the session; a
                // network blip, or a server that is down, keeps the tokens
                // for the next attempt.
                if (error instanceof OidcError && (error.status ?? 0) < 500) {
                    this.clearTokens();
                }
                return null;
            }
        }).finally(() => {
            this.refreshing = null;
        });
        return this.refreshing;
    }

    private async withLock<T>(fn: () => Promise<T>): Promise<T> {
        // Typed as always present, but missing in older browsers.
        const locks = (navigator as Partial<Navigator>).locks;
        if (locks) return locks.request(`${this.tokensKey}:refresh`, fn);
        return fn();
    }

    private async tokenRequest(
        body: Record<string, string>,
    ): Promise<StoredTokens> {
        const response = await fetch(`${this.issuer}/oauth2/token`, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({
                ...body,
                client_id: this.options.clientId,
            }),
        });
        if (!response.ok) {
            const error = (await response.json().catch(() => ({}))) as {
                error?: string;
                error_description?: string;
            };
            throw new OidcError(
                error.error ?? `http_${response.status}`,
                error.error_description ?? "Token request failed",
                response.status,
            );
        }
        const json = (await response.json()) as TokenResponse;
        return {
            accessToken: json.access_token,
            refreshToken: json.refresh_token ?? null,
            idToken: json.id_token ?? null,
            expiresAt: Date.now() + json.expires_in * 1000,
        };
    }

    private readTokens(): StoredTokens | null {
        try {
            const raw = localStorage.getItem(this.tokensKey);
            return raw ? (JSON.parse(raw) as StoredTokens) : null;
        } catch {
            return null;
        }
    }

    private writeTokens(tokens: StoredTokens) {
        localStorage.setItem(this.tokensKey, JSON.stringify(tokens));
        this.emit();
    }

    private clearTokens() {
        localStorage.removeItem(this.tokensKey);
        this.emit();
    }

    private emit() {
        this.listeners.forEach((listener) => listener());
    }
}
