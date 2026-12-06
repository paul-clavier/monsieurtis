import { createHash, randomBytes } from "node:crypto";
import { chmod, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { info } from "../../../utils/log";

/**
 * Signs in to linlin.monsieurtis.com from the terminal, as the `linlin-cli`
 * Hydra client: authorization code + PKCE in the browser, with a loopback
 * redirect (RFC 8252). The tokens are kept in the user's config folder and
 * refreshed when they expire, so one login lasts.
 */

const ISSUER = (
    process.env.LINLIN_OIDC_ISSUER ?? "https://oauth.monsieurtis.com"
).replace(/\/+$/, "");
const CLIENT_ID = "linlin-cli";
// Registered on the Hydra client (infra/identity/variables.tf).
const PORT = 53682;
const REDIRECT_URI = `http://127.0.0.1:${PORT}/callback`;
const SCOPE = "openid offline_access profile email";
const LOGIN_TIMEOUT_MS = 5 * 60_000;

export const TOKEN_FILE = join(
    process.env.XDG_CONFIG_HOME ?? join(homedir(), ".config"),
    "monsieurtis",
    "linlin-token.json",
);

interface StoredToken {
    accessToken: string;
    refreshToken: string | null;
    /** Epoch ms. */
    expiresAt: number;
}

interface TokenResponse {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
}

export class NotSignedInError extends Error {
    constructor(reason = "not signed in") {
        super(`${reason}: run \`tis linlin login\` first`);
    }
}

const base64url = (bytes: Buffer): string => bytes.toString("base64url");

const endpoints = async (): Promise<{
    authorization: string;
    token: string;
}> => {
    const res = await fetch(`${ISSUER}/.well-known/openid-configuration`);
    if (!res.ok) throw new Error(`OIDC discovery failed (${res.status})`);
    const config = (await res.json()) as {
        authorization_endpoint: string;
        token_endpoint: string;
    };
    return {
        authorization: config.authorization_endpoint,
        token: config.token_endpoint,
    };
};

const save = async (token: TokenResponse, previous?: StoredToken) => {
    const stored: StoredToken = {
        accessToken: token.access_token,
        // Hydra rotates refresh tokens; keep the old one if none came back.
        refreshToken: token.refresh_token ?? previous?.refreshToken ?? null,
        expiresAt: Date.now() + (token.expires_in ?? 3600) * 1000,
    };
    await mkdir(dirname(TOKEN_FILE), { recursive: true, mode: 0o700 });
    await writeFile(TOKEN_FILE, JSON.stringify(stored, null, 2), {
        mode: 0o600,
    });
    await chmod(TOKEN_FILE, 0o600);
    return stored;
};

const load = async (): Promise<StoredToken | null> => {
    try {
        return JSON.parse(await readFile(TOKEN_FILE, "utf8")) as StoredToken;
    } catch {
        return null;
    }
};

const postToken = async (
    url: string,
    form: Record<string, string>,
): Promise<TokenResponse> => {
    const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams(form),
    });
    const body = (await res.json().catch(() => ({}))) as TokenResponse & {
        error?: string;
        error_description?: string;
    };
    if (!res.ok) {
        throw new Error(
            `token request failed: ${body.error_description ?? body.error ?? res.status}`,
        );
    }
    return body;
};

const openBrowser = (url: string) => {
    const cmd =
        process.platform === "darwin"
            ? ["open", url]
            : process.platform === "win32"
              ? ["cmd", "/c", "start", "", url]
              : ["xdg-open", url];
    try {
        Bun.spawn(cmd, { stdout: "ignore", stderr: "ignore" });
    } catch {
        // The URL is printed too.
    }
};

const page = (title: string, text: string) =>
    new Response(
        `<!doctype html><meta charset="utf-8"><title>${title}</title><body style="font:16px system-ui;margin:15vh auto;max-width:28em"><h1>${title}</h1><p>${text}</p></body>`,
        { headers: { "content-type": "text/html; charset=utf-8" } },
    );

/** Runs the browser sign-in and stores the tokens. */
export const login = async (): Promise<void> => {
    const { authorization, token } = await endpoints();
    const verifier = base64url(randomBytes(32));
    const challenge = base64url(createHash("sha256").update(verifier).digest());
    const state = base64url(randomBytes(16));

    let settle!: (result: { code: string } | { error: string }) => void;
    const result = new Promise<{ code: string } | { error: string }>(
        (resolve) => (settle = resolve),
    );
    const server = Bun.serve({
        port: PORT,
        hostname: "127.0.0.1",
        fetch(req) {
            const url = new URL(req.url);
            if (url.pathname !== "/callback") {
                return new Response("Not found", { status: 404 });
            }
            const params = url.searchParams;
            if (params.get("state") !== state) {
                return page("Sign-in failed", "The answer did not match.");
            }
            const error = params.get("error");
            const code = params.get("code");
            if (error || !code) {
                settle({
                    error:
                        params.get("error_description") ?? error ?? "no code",
                });
                return page("Sign-in failed", "Go back to your terminal.");
            }
            settle({ code });
            return page(
                "Signed in to Linlin",
                "You can close this tab and go back to your terminal.",
            );
        },
    });

    try {
        const url = new URL(authorization);
        url.search = new URLSearchParams({
            response_type: "code",
            client_id: CLIENT_ID,
            redirect_uri: REDIRECT_URI,
            scope: SCOPE,
            state,
            code_challenge: challenge,
            code_challenge_method: "S256",
        }).toString();
        info("opening your browser to sign in…");
        info(`if it does not open, go to:\n${url.toString()}`);
        openBrowser(url.toString());

        const timeout = new Promise<{ error: string }>((resolve) =>
            setTimeout(
                () => resolve({ error: "timed out waiting for the browser" }),
                LOGIN_TIMEOUT_MS,
            ).unref(),
        );
        const answer = await Promise.race([result, timeout]);
        if ("error" in answer)
            throw new Error(`sign-in failed: ${answer.error}`);

        await save(
            await postToken(token, {
                grant_type: "authorization_code",
                code: answer.code,
                redirect_uri: REDIRECT_URI,
                client_id: CLIENT_ID,
                code_verifier: verifier,
            }),
        );
    } finally {
        await server.stop(true);
    }
};

export const logout = async (): Promise<void> => {
    await rm(TOKEN_FILE, { force: true });
};

/** Exchanges the refresh token for a new access token. */
export const refresh = async (): Promise<string> => {
    const stored = await load();
    if (!stored?.refreshToken) throw new NotSignedInError("session expired");
    const { token } = await endpoints();
    try {
        const next = await postToken(token, {
            grant_type: "refresh_token",
            refresh_token: stored.refreshToken,
            client_id: CLIENT_ID,
        });
        return (await save(next, stored)).accessToken;
    } catch {
        throw new NotSignedInError("session expired");
    }
};

/** A valid access token, refreshed when it is about to expire. */
export const accessToken = async (): Promise<string> => {
    const stored = await load();
    if (!stored) throw new NotSignedInError();
    if (stored.expiresAt - Date.now() > 60_000) return stored.accessToken;
    return refresh();
};
