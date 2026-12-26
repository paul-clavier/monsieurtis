/** Groq, on a key that the user made in its console. */
import { GROQ_PREFIX } from "#shared/models";
import type { AccountUsage, UsageLimit } from "#shared/usage";
import { percentOf } from "#shared/usage";
import { GROQ_MODELS } from "@earendil-works/pi-ai/providers/groq.models";
import { KeyAccount } from "./key-account";
import type { AccountOptions, PiModel } from "./provider-account";
import { NO_COST } from "./provider-account";

export const GROQ_URL = "https://api.groq.com/openai/v1";

/** It says if a text is safe, and doesn't answer it. */
const NOT_FOR_CHAT = "openai/gpt-oss-safeguard-20b";

/** The models among `offered` that Pi knows how to use. */
export const groqModels = (offered: string[]): PiModel[] =>
    (Object.values(GROQ_MODELS) as unknown as PiModel[])
        .filter((m) => m.id !== NOT_FOR_CHAT && offered.includes(m.id))
        .map((m) => ({
            id: `${GROQ_PREFIX}${m.id}`,
            name: m.name,
            reasoning: m.reasoning,
            ...(m.thinkingLevelMap && { thinkingLevelMap: m.thinkingLevelMap }),
            ...(m.compat && { compat: m.compat }),
            input: m.input,
            contextWindow: m.contextWindow,
            maxTokens: m.maxTokens,
            cost: NO_COST,
        }));

/**
 * Pi's request, as Groq takes it: with its own name for the model, without
 * `store`, which it doesn't support, and with no room kept for the answer, which
 * could count in the tokens allowed a minute.
 */
export const groqRequest = (body: Record<string, unknown>): object => {
    const { max_completion_tokens: _room, store: _store, ...rest } = body;
    const model = String(body.model).replace(GROQ_PREFIX, "");
    return {
        ...rest,
        model,
        // Apart from the answer: Groq asks for it when Qwen is given tools.
        ...(model.startsWith("qwen/") && { reasoning_format: "parsed" }),
    };
};

const UNITS = { d: 86_400_000, h: 3_600_000, m: 60_000, s: 1000, ms: 1 };

/** "2m59.56s", in milliseconds. */
export const groqDuration = (text: string): number =>
    [...text.matchAll(/([\d.]+)(ms|[dhms])/g)].reduce(
        (sum, [, count, unit]) =>
            sum + Number(count) * UNITS[unit as keyof typeof UNITS],
        0,
    );

/** What each answer says is left, of a day's requests and a minute's tokens. */
export const groqLimits = (headers: Headers, now = Date.now()): UsageLimit[] =>
    (
        [
            ["requests", "Requests today"],
            ["tokens", "Tokens this minute"],
        ] as const
    ).flatMap(([kind, name]) => {
        const read = (part: string) =>
            headers.get(`x-ratelimit-${part}-${kind}`);
        const limit = Number(read("limit") ?? NaN);
        const left = Number(read("remaining") ?? NaN);
        if (!(limit > 0) || !(left >= 0)) return [];
        const used = Math.max(0, limit - left);
        return [
            {
                name,
                percent: percentOf(used, limit),
                detail: `${used.toLocaleString("en")} of ${limit.toLocaleString("en")}`,
                resetsAt: now + groqDuration(read("reset") ?? ""),
            },
        ];
    });

export class GroqAccount extends KeyAccount {
    protected override readonly maker = "Groq";
    protected override readonly first = `${GROQ_PREFIX}openai/gpt-oss-120b`;

    constructor(
        /** Where the API is, with its version. */
        private readonly apiUrl: string,
        options: AccountOptions,
    ) {
        super("groq", options);
    }

    /** By model: each has its own. Those of the key they were read with. */
    private readonly limits = new Map<string, UsageLimit[]>();
    private limitsKey: string | null = null;

    answered(model: string, headers: Headers) {
        const limits = groqLimits(headers);
        if (limits.length === 0) return;
        this.forgetOthers();
        this.limits.set(model, limits);
    }

    /** Only known since the last answer: Groq can't be asked. */
    override usage(model: string | null): Promise<AccountUsage> {
        this.forgetOthers();
        const names = new Map(this.known().map((m) => [m.id, m.name]));
        const limits = [...this.limits]
            .filter(([id]) => model === null || id === model)
            .flatMap(([id, own]) =>
                own
                    .filter((l) => (l.resetsAt ?? 0) > Date.now())
                    .map((l) =>
                        model === null
                            ? {
                                  ...l,
                                  name: `${names.get(id) ?? id}: ${l.name.toLowerCase()}`,
                              }
                            : l,
                    ),
            );
        return Promise.resolve({ limits, facts: [] });
    }

    private forgetOthers() {
        if (this.limitsKey !== this.secret) this.limits.clear();
        this.limitsKey = this.secret;
    }

    protected isRefused(status: number) {
        return status === 401;
    }

    protected ask(key: string) {
        return fetch(`${this.apiUrl}/models`, {
            headers: { Authorization: `Bearer ${key}` },
            signal: AbortSignal.timeout(15_000),
        });
    }

    protected async read(response: Response) {
        const { data = [] } = (await response.json()) as {
            data?: { id: string; active?: boolean }[];
        };
        return groqModels(
            data.filter((m) => m.active !== false).map((m) => m.id),
        );
    }
}
