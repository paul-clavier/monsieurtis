/**
 * The OpenRouter account, signed in to in the browser (OAuth with PKCE), for
 * its free models. OpenRouter answers with a key made for Kuma.
 */
import { FREE_ROUTER } from "#shared/models";
import type { AccountUsage } from "#shared/usage";
import { NO_USAGE, percentOf } from "#shared/usage";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { keptFor } from "./kept";
import { freePort } from "./loopback";
import type { AccountOptions, PiModel, SignIn } from "./provider-account";
import { NO_COST, ProviderAccount } from "./provider-account";

const USAGE_KEPT_MS = 30_000;
const FIRST_MODEL = "z-ai/glm-5.3:free";

interface Offered {
    id: string;
    name: string;
    context_length: number;
    expiration_date?: string | null;
    pricing: { prompt: string; completion: string };
    supported_parameters?: string[] | null;
    architecture?: { input_modalities?: string[] };
    top_provider?: { max_completion_tokens?: number | null };
}

const ROUTER: PiModel = {
    id: FREE_ROUTER,
    name: "Free Models Router",
    reasoning: true,
    input: ["text", "image"],
    contextWindow: 200_000,
    maxTokens: 32_000,
    cost: NO_COST,
};

/** The models that cost nothing and can use tools. */
export const freeModels = (offered: Offered[], now = new Date()): PiModel[] => [
    ...offered
        .filter(
            (m) =>
                m.id.endsWith(":free") &&
                // Another name of a model that's in the list too.
                !m.id.startsWith("~") &&
                Number(m.pricing.prompt) === 0 &&
                Number(m.pricing.completion) === 0 &&
                m.supported_parameters?.includes("tools") &&
                !(m.expiration_date && new Date(m.expiration_date) <= now),
        )
        .map((m) => ({
            id: m.id,
            // Without its maker: "Z.ai: GLM 5.3 (free)".
            name: m.name
                .replace(/^[^:]+: /, "")
                .replace(/\s+/g, " ")
                .trim(),
            reasoning: m.supported_parameters!.includes("reasoning"),
            input: m.architecture?.input_modalities?.includes("image")
                ? (["text", "image"] as const).slice()
                : (["text"] as const).slice(),
            contextWindow: m.context_length,
            maxTokens: Math.min(
                m.top_provider?.max_completion_tokens ?? 32_000,
                Math.floor(m.context_length / 2),
            ),
            cost: NO_COST,
        })),
    ROUTER,
];

/** OpenRouter takes three models a request at most, the chosen one included. */
const OTHERS = 2;
/** Below this, a model can't hold a session and its tools. */
const ENOUGH_CONTEXT = 100_000;

/**
 * Who answers when `model` can't: free models are often overloaded. After a
 * failure, the next ones in the list are tried. They are all free.
 */
export const otherModels = (
    known: PiModel[],
    model: string,
    failures: number,
): string[] => {
    if (!model.endsWith(":free")) return [];
    const others = known
        .filter(
            (m) =>
                m.id.endsWith(":free") &&
                m.id !== model &&
                m.contextWindow >= ENOUGH_CONTEXT,
        )
        .map((m) => m.id);
    const from = others.length > 0 ? (failures * OTHERS) % others.length : 0;
    return [...others.slice(from), ...others.slice(0, from)].slice(0, OTHERS);
};

/** What OpenRouter says of a key. In dollars, but for the requests. */
export interface KeyUsage {
    limit?: number | null;
    limit_remaining?: number | null;
    usage_daily?: number;
    usage_weekly?: number;
    usage_monthly?: number;
    free_model_daily_requests?: { used: number; limit: number } | null;
}

const dollars = (amount: number) =>
    `$${amount.toFixed(amount > 0 && amount < 0.01 ? 4 : 2)}`;

export const openrouterUsage = (
    key: KeyUsage,
    now = new Date(),
): AccountUsage => {
    const free = key.free_model_daily_requests;
    const { limit, limit_remaining: left } = key;
    const spent = [
        ["Spent today", key.usage_daily],
        ["Spent this week", key.usage_weekly],
        ["Spent this month", key.usage_monthly],
    ] as const;
    return {
        limits: [
            ...(free
                ? [
                      {
                          name: "Free requests today",
                          percent: percentOf(free.used, free.limit),
                          detail: `${free.used} of ${free.limit}`,
                          // Its day is UTC's.
                          resetsAt: Date.UTC(
                              now.getUTCFullYear(),
                              now.getUTCMonth(),
                              now.getUTCDate() + 1,
                          ),
                      },
                  ]
                : []),
            ...(typeof limit === "number" && typeof left === "number"
                ? [
                      {
                          name: "Credits of this key",
                          percent: percentOf(limit - left, limit),
                          detail: `${dollars(limit - left)} of ${dollars(limit)}`,
                          resetsAt: null,
                      },
                  ]
                : []),
        ],
        // Free models cost nothing: most accounts have nothing to show.
        facts: key.usage_monthly
            ? spent.map(([name, amount]) => ({
                  name,
                  value: dollars(amount ?? 0),
              }))
            : [],
    };
};

export class OpenRouterAccount extends ProviderAccount {
    protected override readonly builtIn = [ROUTER];

    constructor(
        /** Where the sign-in page is. */
        private readonly siteUrl: string,
        options: AccountOptions,
    ) {
        super("openrouter", options);
    }

    /** Failed requests in a row. */
    private failures = 0;

    /** Pi's request, with the free models that can answer instead. */
    withOthers(body: Record<string, unknown>) {
        const model = String(body.model);
        const others = otherModels(this.known(), model, this.failures);
        return others.length > 0
            ? { ...body, models: [model, ...others] }
            : body;
    }

    answered(ok: boolean) {
        this.failures = ok ? 0 : this.failures + 1;
    }

    key(): string | null {
        return this.secret;
    }

    private readonly keyUsage = keptFor(USAGE_KEPT_MS, async (key) => {
        const response = await this.askAbout(key);
        if (!response?.ok) throw new Error("OpenRouter didn't say");
        const { data } = (await response.json()) as { data: KeyUsage };
        return openrouterUsage(data);
    });

    override async usage(): Promise<AccountUsage> {
        const key = this.secret;
        return key ? this.keyUsage(key) : NO_USAGE;
    }

    private askAbout(key: string) {
        return fetch(`${this.siteUrl}/api/v1/key`, {
            headers: { Authorization: `Bearer ${key}` },
            signal: AbortSignal.timeout(15_000),
        }).catch(() => null);
    }

    /** Uses a key the user's own app was given, or none. */
    adopt(key: string | null) {
        this.secret = key;
        this.cancel();
        if (key) void this.models().catch(() => undefined);
    }

    /** A key the user made on OpenRouter, once OpenRouter has taken it. */
    async useKey(key: string) {
        const response = await this.askAbout(key);
        if (!response) throw new Error("OpenRouter can't be reached");
        if ([401, 403].includes(response.status))
            throw new Error("OpenRouter doesn't take this key");
        if (!response.ok)
            throw new Error(`OpenRouter didn't answer (${response.status})`);
        this.adopt(key);
    }

    /** OpenRouter no longer takes the key: it was deleted there. */
    refused() {
        this.signedOut();
    }

    firstModel(): string {
        return this.known().some((m) => m.id === FIRST_MODEL)
            ? FIRST_MODEL
            : FREE_ROUTER;
    }

    protected async prepare(): Promise<SignIn> {
        const verifier = randomBytes(32).toString("base64url");
        const port = await freePort();
        // Unguessable: it's what tells the redirect from other requests.
        const path = `/openrouter/${randomUUID()}`;
        const params = new URLSearchParams({
            callback_url: `http://localhost:${port}${path}`,
            code_challenge: createHash("sha256")
                .update(verifier)
                .digest("base64url"),
            code_challenge_method: "S256",
            key_label: "Kuma",
        });
        return {
            port,
            path,
            state: null,
            url: `${this.siteUrl}/auth?${params}`,
            finish: async (answer) => ({
                secret: await this.exchange(answer.get("code"), verifier),
                models: await this.list().catch(() => null),
            }),
        };
    }

    protected async list(): Promise<PiModel[]> {
        const response = await fetch(`${this.siteUrl}/api/v1/models`, {
            signal: AbortSignal.timeout(15_000),
        });
        if (!response.ok) throw new Error(`No models (${response.status})`);
        const { data } = (await response.json()) as { data: Offered[] };
        return freeModels(data);
    }

    private async exchange(code: string | null, verifier: string) {
        if (!code) throw new Error("The sign-in wasn't completed");
        const response = await fetch(`${this.siteUrl}/api/v1/auth/keys`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                code,
                code_verifier: verifier,
                code_challenge_method: "S256",
            }),
            signal: AbortSignal.timeout(30_000),
        });
        const { key } = (await response.json().catch(() => ({}))) as {
            key?: unknown;
        };
        if (!response.ok || typeof key !== "string" || !key)
            throw new Error(`Sign-in failed (${response.status})`);
        return key;
    }
}
