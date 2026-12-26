/**
 * The user's ChatGPT plan, through OpenAI's "Sign in with ChatGPT" for apps
 * that run on the user's computer:
 * https://developers.openai.com/siwc/token-sharing-open-source
 * Kuma has no client of its own there: OpenAI issues one at each sign-in.
 */
import { OPENAI_MODELS } from "@earendil-works/pi-ai/providers/openai.models";
import type { webcrypto } from "node:crypto";
import {
    createHash,
    createPublicKey,
    randomBytes,
    randomUUID,
    verify,
} from "node:crypto";
import { freePort, isFree } from "./loopback";
import type { AccountOptions, PiModel, SignIn } from "./provider-account";
import { NO_COST, ProviderAccount } from "./provider-account";

const NEW_CLIENT = "dynamic_agent_client";
const RESOURCE = "https://api.openai.com/v1";
const PLAN_SCOPE = "chatgpt.tokens.use.direct";
const SCOPE = `openid profile email offline_access resource.invoke ${PLAN_SCOPE}`;
/** The port of OpenAI's own example, which its Codex CLI uses too. */
const PORT = 1455;
const PATH = "/auth/callback";
const EXPIRY_MARGIN_MS = 3 * 60_000;
const CLOCK_SKEW_S = 60;
/** This installation, as OpenAI asks for: always the same, and opaque. */
const HOST = "chatgpt-host";
/** The refresh token is of no use any more: the user has to sign in again. */
const REFUSED = new Set([
    "invalid_grant",
    "invalid_refresh_token",
    "token_expired",
    "refresh_token_expired",
    "refresh_token_invalidated",
    "refresh_token_reused",
]);

type Jwk = webcrypto.JsonWebKey & { kid?: string };

interface Tokens {
    clientId: string;
    accessToken: string;
    refreshToken: string;
    expiresAt: number;
}

interface TokenReply {
    access_token?: string;
    refresh_token?: string;
    id_token?: string;
    expires_in?: number;
    scope?: string;
}

class RefusedError extends Error {}

const random = () => randomBytes(32).toString("base64url");

/** Throws unless OpenAI signed this ID token for this very sign-in. */
export const checkIdToken = (
    token: string,
    keys: Jwk[],
    expected: { issuer: string; audience: string; nonce: string },
    now = Date.now(),
) => {
    const [head = "", body = "", signature = ""] = token.split(".");
    const read = (part: string) =>
        JSON.parse(Buffer.from(part, "base64url").toString()) as Record<
            string,
            unknown
        >;
    const { alg, kid } = read(head);
    const key = keys.find((k) => k.kid === kid);
    if (
        alg !== "RS256" ||
        !key ||
        !verify(
            "RSA-SHA256",
            Buffer.from(`${head}.${body}`),
            createPublicKey({ key, format: "jwk" }),
            Buffer.from(signature, "base64url"),
        )
    )
        throw new Error("Sign-in failed: unknown signature");
    const { iss, aud, exp, nonce } = read(body);
    if (
        iss !== expected.issuer ||
        !(Array.isArray(aud) ? aud : [aud]).includes(expected.audience) ||
        typeof exp !== "number" ||
        exp + CLOCK_SKEW_S < now / 1000 ||
        nonce !== expected.nonce
    )
        throw new Error("Sign-in failed: not for this sign-in");
};

/** The account's models, described with what Pi knows about them. */
export const planModels = (
    offered: { slug: string; display_name?: string; visibility?: string }[],
): PiModel[] =>
    offered
        .filter((m) => m.visibility === "list")
        .map(({ slug, display_name }) => {
            const model = OPENAI_MODELS[slug as keyof typeof OPENAI_MODELS] as
                | Partial<PiModel>
                | undefined;
            return {
                id: slug,
                name: display_name ?? slug,
                reasoning: model?.reasoning ?? true,
                ...(model?.thinkingLevelMap && {
                    thinkingLevelMap: model.thinkingLevelMap,
                }),
                input: model?.input ?? ["text"],
                contextWindow: model?.contextWindow ?? 200_000,
                maxTokens: model?.maxTokens ?? 32_000,
                cost: NO_COST,
            };
        });

/** All that ChatGPT plans take. The rest is refused, so it is left out. */
const TAKEN = [
    "model",
    "input",
    "instructions",
    "tools",
    "tool_choice",
    "parallel_tool_calls",
    "reasoning",
    "include",
    "text",
    "prompt_cache_key",
];

export const planRequest = (body: Record<string, unknown>) => ({
    ...Object.fromEntries(
        Object.entries(body).filter(([name]) => TAKEN.includes(name)),
    ),
    input: Array.isArray(body.input)
        ? (body.input as { role?: string }[]).map((item) =>
              item.role === "system" ? { ...item, role: "developer" } : item,
          )
        : body.input,
    store: false,
    stream: true,
});

export class ChatGptAccount extends ProviderAccount {
    private renewing: Promise<string | null> | null = null;

    constructor(
        private readonly urls: { auth: string; api: string },
        options: AccountOptions,
        /** A client OpenAI issued before, for the same user. */
        private readonly knownClient: () => string | null = () => null,
    ) {
        super("chatgpt", options);
    }

    firstModel(): string {
        return this.known()[0]!.id;
    }

    /**
     * What to call OpenAI with, renewed when it ends, or when OpenAI `refused`
     * it. `null` when signed out.
     */
    async token(refused?: string): Promise<string | null> {
        const tokens = this.tokens();
        if (!tokens) return null;
        if (tokens.accessToken !== refused && tokens.expiresAt > Date.now())
            return tokens.accessToken;
        // One at a time: a refresh token is good for one use.
        this.renewing ??= this.renew(tokens).finally(
            () => (this.renewing = null),
        );
        return this.renewing;
    }

    override signOut() {
        void this.endSession();
    }

    /** Signs out, and returns once OpenAI knows it. */
    async endSession() {
        const { secret } = this;
        super.signOut();
        if (secret) await this.discard(secret);
    }

    /** What the user's other sign-ins have in common. `null`: signed out. */
    clientId(): string | null {
        return this.tokens()?.clientId ?? null;
    }

    /**
     * Hands over a sign-in made for another computer, which renews it from then
     * on: a refresh token is good for one use, so only one may have it.
     */
    handedOver() {
        this.adopt(null);
    }

    /**
     * `client`: the one OpenAI just issued, when it then refused the sign-in.
     * Asked again with it, OpenAI's page says why (a plan that isn't eligible,
     * most often), as its own sample does.
     */
    protected async prepare(
        client = this.knownClient() ?? undefined,
    ): Promise<SignIn> {
        const { store } = this.options;
        const host = store.setting(HOST) ?? `urn:uuid:${randomUUID()}`;
        store.setSetting(HOST, host);
        const port = (await isFree(PORT)) ? PORT : await freePort();
        const [verifier, state, nonce] = [random(), random(), random()];
        const redirectUri = `http://127.0.0.1:${port}${PATH}`;
        const params = new URLSearchParams({
            client_id: client ?? NEW_CLIENT,
            ...(!client && { agent_name_hint: "Kuma" }),
            ext_agent_host_id: host,
            response_type: "code",
            redirect_uri: redirectUri,
            resource: RESOURCE,
            scope: SCOPE,
            state,
            nonce,
            code_challenge: createHash("sha256")
                .update(verifier)
                .digest("base64url"),
            code_challenge_method: "S256",
        });
        return {
            port,
            path: PATH,
            state,
            url: `${this.urls.auth}/api/accounts/authorize?${params}`,
            finish: async (answer) => {
                const code = answer.get("code");
                const clientId = answer.get("client_id") ?? client;
                if (
                    !code ||
                    !clientId ||
                    clientId === NEW_CLIENT ||
                    (client && clientId !== client)
                )
                    throw new Error("The sign-in wasn't completed");
                const reply = await this.exchange(clientId, {
                    grant_type: "authorization_code",
                    code,
                    code_verifier: verifier,
                    redirect_uri: redirectUri,
                }).catch((error: Error) => {
                    if (!(error instanceof RefusedError)) throw error;
                    if (client)
                        throw new Error(
                            "ChatGPT refused this account: its plan may not be eligible",
                        );
                    return null;
                });
                if (!reply) return { next: await this.prepare(clientId) };
                const secret = JSON.stringify(reply.tokens);
                try {
                    checkIdToken(reply.idToken, await this.keys(), {
                        issuer: this.urls.auth,
                        audience: clientId,
                        nonce,
                    });
                    const models = await this.listWith(
                        reply.tokens.accessToken,
                    );
                    if (models.length === 0)
                        throw new Error("No models for this account");
                    return { secret, models };
                } catch (error) {
                    void this.discard(secret);
                    throw error;
                }
            },
        };
    }

    protected async list(): Promise<PiModel[]> {
        const token = await this.token();
        return token ? this.listWith(token) : [];
    }

    /** Ends Kuma's access at OpenAI too. */
    protected override async discard(secret: string): Promise<void> {
        const { refreshToken, clientId } = JSON.parse(secret) as Tokens;
        for (const wait of [0, 1000, 4000]) {
            await new Promise((resolve) => setTimeout(resolve, wait));
            const response = await fetch(
                `${this.urls.auth}/api/accounts/oauth/revoke`,
                {
                    method: "POST",
                    body: new URLSearchParams({
                        token: refreshToken,
                        token_type_hint: "refresh_token",
                        client_id: clientId,
                    }),
                    signal: AbortSignal.timeout(10_000),
                },
            ).catch(() => null);
            if (response?.ok) return;
            if (response && response.status < 500) break;
        }
        if (this.state().status === "none")
            this.fail("Still connected in ChatGPT's settings");
    }

    private tokens(): Tokens | null {
        const { secret } = this;
        return secret ? (JSON.parse(secret) as Tokens) : null;
    }

    private async renew(old: Tokens): Promise<string | null> {
        const kept = this.secret;
        try {
            const { tokens } = await this.exchange(old.clientId, {
                grant_type: "refresh_token",
                refresh_token: old.refreshToken,
            });
            const secret = JSON.stringify(tokens);
            if (this.secret !== kept) {
                // Signed out meanwhile.
                void this.discard(secret);
                return null;
            }
            this.secret = secret;
            return tokens.accessToken;
        } catch (error) {
            if (!(error instanceof RefusedError)) throw error;
            if (this.secret === kept) this.signedOut();
            return null;
        }
    }

    private async exchange(
        clientId: string,
        grant: Record<string, string>,
    ): Promise<{ tokens: Tokens; idToken: string }> {
        const response = await fetch(
            `${this.urls.auth}/api/accounts/oauth/token`,
            {
                method: "POST",
                body: new URLSearchParams({
                    client_id: clientId,
                    resource: RESOURCE,
                    ...grant,
                }),
                signal: AbortSignal.timeout(30_000),
            },
        );
        const reply = (await response
            .json()
            .catch(() => ({}))) as TokenReply & {
            error?: string | { code?: string; message?: string };
            error_description?: string;
        };
        if (!response.ok) {
            const code =
                typeof reply.error === "string"
                    ? reply.error
                    : reply.error?.code;
            const said =
                reply.error_description ??
                (typeof reply.error === "object"
                    ? reply.error.message
                    : undefined);
            const message = `ChatGPT refused the sign-in: ${said ?? code ?? response.status}`;
            throw code && REFUSED.has(code)
                ? new RefusedError(message)
                : new Error(message);
        }
        if (!reply.access_token || !reply.refresh_token || !reply.expires_in)
            throw new Error("ChatGPT sign-in failed");
        if (!reply.scope?.split(" ").includes(PLAN_SCOPE))
            throw new Error("ChatGPT plan use isn't enabled");
        return {
            idToken: reply.id_token ?? "",
            tokens: {
                clientId,
                accessToken: reply.access_token,
                refreshToken: reply.refresh_token,
                expiresAt:
                    Date.now() + reply.expires_in * 1000 - EXPIRY_MARGIN_MS,
            },
        };
    }

    private async keys() {
        const response = await fetch(
            `${this.urls.auth}/.well-known/jwks.json`,
            { signal: AbortSignal.timeout(15_000) },
        );
        return ((await response.json()) as { keys: Jwk[] }).keys;
    }

    private async listWith(token: string): Promise<PiModel[]> {
        const response = await fetch(`${this.urls.api}/models`, {
            headers: { Authorization: `Bearer ${token}` },
            signal: AbortSignal.timeout(15_000),
        });
        if (!response.ok)
            throw new Error(
                response.status === 403
                    ? "This ChatGPT account can't be used in other apps"
                    : `ChatGPT gave no models (${response.status})`,
            );
        const { models } = (await response.json()) as {
            models?: Parameters<typeof planModels>[0];
        };
        return planModels(models ?? []);
    }
}
