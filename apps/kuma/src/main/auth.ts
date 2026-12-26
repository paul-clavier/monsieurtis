/**
 * MonsieurTis SSO, the way a desktop app does it (RFC 8252): the sign-in runs
 * in the user's browser, and comes back to a port of this computer. Kuma is a
 * public client of Hydra, so PKCE stands in for a secret.
 */
import type { AppState } from "#shared/types";
import { createAccessTokenVerifier } from "@monsieurtis/ory";
import { createHash, randomBytes } from "node:crypto";
import { listenForRedirect } from "./loopback";
import type { Store } from "./store";

const CLIENT_ID = "kuma";
const PORT = 54218;
const PATH = "/auth/callback";
/** Registered for the client in `infra/identity/variables.tf`. */
const REDIRECT_URI = `http://localhost:${PORT}${PATH}`;
const EXPIRY_MARGIN_MS = 60_000;

interface Tokens {
    accessToken: string;
    refreshToken: string | null;
    idToken: string | null;
    expiresAt: number;
}

class RejectedError extends Error {}

const random = () => randomBytes(32).toString("base64url");

const claims = (jwt: string): Record<string, unknown> =>
    JSON.parse(
        Buffer.from(jwt.split(".")[1] ?? "", "base64url").toString() || "{}",
    ) as Record<string, unknown>;

export class Auth {
    error: string | null = null;
    private checking: Promise<void> | null = null;
    private pending: { cancel: () => void } | null = null;

    constructor(
        private readonly store: Store,
        private readonly issuer: string,
        private readonly openBrowser: (url: string) => Promise<void>,
        private readonly changed: () => void,
    ) {}

    user(): AppState["user"] {
        const tokens = this.read();
        if (!tokens) return null;
        const { email, name } = tokens.idToken ? claims(tokens.idToken) : {};
        const full =
            name && typeof name === "object"
                ? Object.values(name)
                      .filter((part) => typeof part === "string")
                      .join(" ")
                : name;
        return {
            email: typeof email === "string" ? email : null,
            name: typeof full === "string" && full ? full : null,
        };
    }

    async signIn(): Promise<void> {
        await this.pending?.cancel();
        this.error = null;
        this.changed();
        const state = random();
        const nonce = random();
        const verifier = random();
        try {
            const redirect = await listenForRedirect(PORT, PATH, state);
            this.pending = redirect;
            const params = new URLSearchParams({
                response_type: "code",
                client_id: CLIENT_ID,
                redirect_uri: REDIRECT_URI,
                scope: "openid offline_access profile email",
                state,
                nonce,
                code_challenge: createHash("sha256")
                    .update(verifier)
                    .digest("base64url"),
                code_challenge_method: "S256",
            });
            await this.openBrowser(`${this.issuer}/oauth2/auth?${params}`);
            const code = (await redirect.result).get("code");
            if (!code) throw new Error("Sign-in could not be verified");
            const tokens = await this.request({
                grant_type: "authorization_code",
                code,
                redirect_uri: REDIRECT_URI,
                code_verifier: verifier,
            });
            if (!tokens.idToken || claims(tokens.idToken).nonce !== nonce)
                throw new Error("Sign-in could not be verified");
            // Signed by Hydra, and for Kuma: not a token of another app.
            await createAccessTokenVerifier({
                issuerUrl: this.issuer,
                clientId: CLIENT_ID,
            })(tokens.accessToken);
            this.write(tokens);
        } catch (error) {
            this.error = (error as Error).message;
        }
        this.changed();
    }

    /** Who calls Kuma's own server. */
    async account(): Promise<{ user: string; token: string } | null> {
        await this.check();
        const token = this.read()?.accessToken;
        const { sub } = token ? claims(token) : {};
        return token && typeof sub === "string" ? { user: sub, token } : null;
    }

    /** Ends the session if the SSO revoked it. Being offline doesn't. */
    check(): Promise<void> {
        // A refresh token works once: two at a time would end the session.
        this.checking ??= this.renew().finally(() => (this.checking = null));
        return this.checking;
    }

    private async renew(): Promise<void> {
        const tokens = this.read();
        if (!tokens || tokens.expiresAt - EXPIRY_MARGIN_MS > Date.now()) return;
        try {
            if (!tokens.refreshToken) throw new RejectedError();
            const next = await this.request({
                grant_type: "refresh_token",
                refresh_token: tokens.refreshToken,
            });
            this.write({
                ...next,
                refreshToken: next.refreshToken ?? tokens.refreshToken,
                idToken: next.idToken ?? tokens.idToken,
            });
        } catch (error) {
            if (!(error instanceof RejectedError)) return;
            this.write(null);
            this.changed();
        }
    }

    async signOut(): Promise<void> {
        const tokens = this.read();
        this.write(null);
        this.changed();
        if (!tokens?.refreshToken) return;
        await fetch(`${this.issuer}/oauth2/revoke`, {
            method: "POST",
            body: new URLSearchParams({
                token: tokens.refreshToken,
                token_type_hint: "refresh_token",
                client_id: CLIENT_ID,
            }),
        }).catch(() => undefined);
    }

    private async request(body: Record<string, string>): Promise<Tokens> {
        const response = await fetch(`${this.issuer}/oauth2/token`, {
            method: "POST",
            body: new URLSearchParams({ ...body, client_id: CLIENT_ID }),
        });
        const json = (await response.json().catch(() => ({}))) as Record<
            string,
            string
        >;
        if (!response.ok) {
            const message =
                json.error_description ?? `Sign-in failed (${response.status})`;
            throw response.status < 500
                ? new RejectedError(message)
                : new Error(message);
        }
        return {
            accessToken: json.access_token!,
            refreshToken: json.refresh_token ?? null,
            idToken: json.id_token ?? null,
            expiresAt: Date.now() + Number(json.expires_in) * 1000,
        };
    }

    private read(): Tokens | null {
        const value = this.store.secret("auth");
        return value ? (JSON.parse(value) as Tokens) : null;
    }

    private write(tokens: Tokens | null) {
        this.store.setSecret("auth", tokens ? JSON.stringify(tokens) : null);
    }
}
