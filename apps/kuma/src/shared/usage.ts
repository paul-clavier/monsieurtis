/** How much of the models, and of the server, was used. */
import type { Provider } from "./models";

/** What a provider allows, and how much of it is gone. */
export interface UsageLimit {
    name: string;
    /** From 0 to 100. */
    percent: number;
    /** The same in its own unit: "12 of 50". */
    detail: string | null;
    resetsAt: number | null;
}

export interface UsageFact {
    name: string;
    value: string;
}

/** What a provider says of the account. */
export interface AccountUsage {
    /** Empty: it doesn't say. */
    limits: UsageLimit[];
    facts: UsageFact[];
}

export const NO_USAGE: AccountUsage = { limits: [], facts: [] };

export interface TokenCount {
    /** With what the provider had in its cache. */
    input: number;
    output: number;
}

export interface ProviderUsage extends AccountUsage {
    /** Why the limits aren't there, when they should be. */
    error: string | null;
    /** By the sessions of this computer. */
    today: TokenCount;
    /** Today and the 29 days before. */
    month: TokenCount;
}

/** In dollars, since the first of the month (UTC), as Modal counts them. */
export interface RemoteUsage {
    /** Kuma's server and sandboxes. `null`: Modal doesn't say. */
    kuma: number | null;
    /** All that runs on the account. */
    account: number;
    /** What is left to pay once the credits are taken off. */
    billed: number;
}

/** Where each provider shows it all. */
export const USAGE_URLS: Record<Provider, string> = {
    openrouter: "https://openrouter.ai/activity",
    chatgpt: "https://chatgpt.com/settings/usage",
    claude: "https://claude.ai/settings/usage",
    gemini: "https://aistudio.google.com/rate-limit",
    groq: "https://console.groq.com/settings/limits",
};

export const percentOf = (used: number, limit: number): number =>
    limit > 0 ? Math.min(100, Math.max(0, (used / limit) * 100)) : 0;

/** The one that will run out first. */
export const highest = (limits: UsageLimit[]): number =>
    Math.max(0, ...limits.map((l) => l.percent));
