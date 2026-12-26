/** Whose models Kuma can run, each signed in to in the browser. */
export const PROVIDERS = ["openrouter", "chatgpt", "claude"] as const;
export type Provider = (typeof PROVIDERS)[number];

export const PROVIDER_NAMES: Record<Provider, string> = {
    openrouter: "OpenRouter",
    chatgpt: "ChatGPT",
    claude: "Claude Code",
};

/** OpenRouter's own choice among its free models, always there. */
export const FREE_ROUTER = "openrouter/free";

/** Only OpenRouter names a model after its maker ("z-ai/glm"). */
export const providerOf = (model: string): Provider =>
    model.includes("/")
        ? "openrouter"
        : model.startsWith("claude-")
          ? "claude"
          : "chatgpt";

/** The server only has OpenRouter: ChatGPT and Claude Code stay on a computer. */
export const serverModel = (model: string | null): string =>
    model && providerOf(model) === "openrouter" ? model : FREE_ROUTER;
