/**
 * Google's Gemini API, on a key that the user made in Google AI Studio. Its
 * free tier is Google's: Kuma only offers the models that have one.
 */
import { GOOGLE_MODELS } from "@earendil-works/pi-ai/providers/google.models";
import { KeyAccount } from "./key-account";
import type { AccountOptions, PiModel } from "./provider-account";
import { NO_COST } from "./provider-account";

/**
 * The models with a free tier, best first. Google's API doesn't say which ones
 * have it, only https://aistudio.google.com/docs/pricing does.
 */
const FREE_TIER = [
    "gemini-helium",
    "gemini-4-hydrogen",
    "gemini-3.8-flash",
    "gemini-3.6-flash",
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-3-flash-preview",
    "gemini-2.5-flash-lite",
];

export const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta";

/** The free-tier models among `offered`, described with what Pi knows. */
export const freeTierModels = (offered: string[]): PiModel[] =>
    FREE_TIER.filter((id) => offered.includes(id)).flatMap((id) => {
        const model = (
            GOOGLE_MODELS as unknown as Record<string, PiModel | undefined>
        )[id];
        if (!model) return [];
        const { name, reasoning, thinkingLevelMap, compat } = model;
        const { input, contextWindow, maxTokens } = model;
        return [
            {
                id,
                name,
                reasoning,
                ...(thinkingLevelMap && { thinkingLevelMap }),
                // How a model is asked to think: its name doesn't always tell.
                ...(compat && { compat }),
                input,
                contextWindow,
                maxTokens,
                cost: NO_COST,
            },
        ];
    });

export class GeminiAccount extends KeyAccount {
    protected override readonly builtIn = freeTierModels(FREE_TIER);
    protected override readonly maker = "Google";
    /** Flash-Lite is the one that is given the most free requests a day. */
    protected override readonly first = "gemini-3.5-flash-lite";

    constructor(
        /** Where the API is, with its version. */
        private readonly apiUrl: string,
        options: AccountOptions,
    ) {
        super("gemini", options);
    }

    /** Google answers 400 to a key that isn't one, as to any wrong request. */
    protected isRefused(status: number, body: string) {
        return (
            status === 401 ||
            (status === 400 && body.includes("API_KEY_INVALID"))
        );
    }

    protected ask(key: string) {
        return fetch(`${this.apiUrl}/models?pageSize=1000`, {
            // Not in the address, which ends up in logs.
            headers: { "x-goog-api-key": key },
            signal: AbortSignal.timeout(15_000),
        });
    }

    protected async read(response: Response) {
        const { models = [] } = (await response.json()) as {
            models?: { name: string }[];
        };
        return freeTierModels(
            models.map(({ name }) => name.replace(/^models\//, "")),
        );
    }
}
