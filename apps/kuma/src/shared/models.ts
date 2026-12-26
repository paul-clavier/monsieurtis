/** Whose models Kuma can run: signed in to in the browser, or with a key. */
export const PROVIDERS = [
    "openrouter",
    "chatgpt",
    "claude",
    "gemini",
    "groq",
] as const;
export type Provider = (typeof PROVIDERS)[number];

export const PROVIDER_NAMES: Record<Provider, string> = {
    openrouter: "OpenRouter",
    chatgpt: "ChatGPT",
    claude: "Claude Code",
    gemini: "Gemini",
    groq: "Groq",
};

/** OpenRouter's own choice among its free models, always there. */
export const FREE_ROUTER = "openrouter/free";

/** Groq has names that OpenRouter has too ("openai/gpt-oss-120b"). */
export const GROQ_PREFIX = "groq:";

/** Then only OpenRouter names a model after its maker ("z-ai/glm"). */
export const providerOf = (model: string): Provider => {
    if (model.startsWith(GROQ_PREFIX)) return "groq";
    if (model.includes("/")) return "openrouter";
    if (model.startsWith("claude-")) return "claude";
    if (model.startsWith("gemini-")) return "gemini";
    return "chatgpt";
};

/** The server only has OpenRouter: the others stay on a computer. */
export const serverModel = (model: string | null): string =>
    model && providerOf(model) === "openrouter" ? model : FREE_ROUTER;
