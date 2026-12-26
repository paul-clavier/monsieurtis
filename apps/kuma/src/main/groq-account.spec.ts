import type { Provider } from "#shared/models";
import { providerOf, remoteModel } from "#shared/models";
import { afterEach, expect, it, vi } from "vitest";
import type { BridgeHandlers } from "./bridge";
import { Bridge } from "./bridge";
import { groqModels, groqRequest } from "./groq-account";

const MODEL = "groq:openai/gpt-oss-120b";

afterEach(() => void vi.unstubAllGlobals());

it("tells Groq's models from OpenRouter's of the same name", () => {
    expect(providerOf(MODEL)).toBe("groq");
    expect(providerOf("openai/gpt-oss-120b")).toBe("openrouter");
    const server = (providers: Provider[]) =>
        remoteModel(MODEL, { providers, model: "openrouter/free" });
    expect(server(["openrouter"])).toBe("openrouter/free");
    expect(server(["openrouter", "groq"])).toBe(MODEL);
});

it("only offers the models that answer", () => {
    expect(
        groqModels([
            "whisper-large-v3",
            "openai/gpt-oss-safeguard-20b",
            "openai/gpt-oss-120b",
        ]).map((m) => m.id),
    ).toEqual([MODEL]);
});

it("has Qwen's reasoning apart from its answer", () => {
    expect(groqRequest({ model: "groq:qwen/qwen3.8-27b" })).toEqual({
        model: "qwen/qwen3.8-27b",
        reasoning_format: "parsed",
    });
});

it("asks Groq with its own name for the model, and the user's key", async () => {
    const local = fetch;
    const asked: [string, RequestInit][] = [];
    vi.stubGlobal("fetch", (url: string, init: RequestInit) => {
        asked.push([url, init]);
        return Promise.resolve(new Response("no", { status: 401 }));
    });
    const failed = vi.fn();
    const answered = vi.fn();
    const bridge = new Bridge(
        {
            replay: () => null,
            groqKey: () => "gsk_1",
            groqRequest,
            groqAnswered: answered,
            groqFailed: failed,
        } as unknown as BridgeHandlers,
        { openrouter: "", chatgpt: "", gemini: "", groq: "https://groq" },
    );
    const url = await bridge.start();
    bridge.admit("pass", "session");
    const response = await local(`${url}/groq/chat/completions`, {
        method: "POST",
        headers: { Authorization: "Bearer pass" },
        body: JSON.stringify({
            model: MODEL,
            max_completion_tokens: 9,
            store: false,
        }),
    });
    expect([response.status, await response.text()]).toEqual([401, "no"]);
    expect(asked[0]![0]).toBe("https://groq/chat/completions");
    expect(answered).toHaveBeenCalledWith(MODEL, expect.any(Headers));
    expect(asked[0]![1]).toMatchObject({
        headers: { Authorization: "Bearer gsk_1" },
        body: '{"model":"openai/gpt-oss-120b"}',
    });
    expect(failed).toHaveBeenCalledWith(401, "no");
});
