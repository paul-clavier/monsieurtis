import type { Provider } from "#shared/models";
import { providerOf, remoteModel } from "#shared/models";
import type { Server } from "node:http";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, expect, it } from "vitest";
import type { BridgeHandlers } from "./bridge";
import { Bridge } from "./bridge";
import { freeTierModels, GeminiAccount } from "./gemini-account";
import type { Store } from "./store";

const GOOD = "a-key-that-google-takes";
const INVALID = JSON.stringify({
    error: { code: 400, details: [{ reason: "API_KEY_INVALID" }] },
});

let google: Server;
let url: string;
let asked: { url: string; key: unknown; body: string }[];
/** What Google answers to a prompt. */
let answer: { status: number; body: string };

beforeEach(async () => {
    asked = [];
    answer = { status: 200, body: "data: {}\n\n" };
    google = createServer((request, response) => {
        let body = "";
        request.on("data", (chunk: Buffer) => (body += chunk.toString()));
        request.on("end", () => {
            const key = request.headers["x-goog-api-key"];
            asked.push({ url: request.url!, key, body });
            if (key !== GOOD) return response.writeHead(400).end(INVALID);
            if (request.method === "GET")
                return response.end(
                    JSON.stringify({
                        models: [
                            { name: "models/gemini-4-carbon" },
                            { name: "models/gemini-3.5-flash-lite" },
                            { name: "models/gemini-3.8-flash" },
                        ],
                    }),
                );
            response.writeHead(answer.status).end(answer.body);
        });
    });
    await new Promise<void>((done) => google.listen(0, "127.0.0.1", done));
    url = `http://127.0.0.1:${(google.address() as AddressInfo).port}`;
});
afterEach(() => void google.close());

const createAccount = () => {
    const kept = new Map<string, string | null>();
    const read = (name: string) => kept.get(name) ?? null;
    const write = (name: string, value: string | null) =>
        void kept.set(name, value);
    return new GeminiAccount(url, {
        store: {
            secret: read,
            setSecret: write,
            setting: read,
            setSetting: write,
        } as unknown as Store,
        open: () => Promise.resolve(),
        onChange: () => undefined,
        onModels: () => undefined,
    });
};

it("tells Gemini's models from the others, and keeps them off the server", () => {
    expect(providerOf("gemini-3.8-flash")).toBe("gemini");
    expect(providerOf("google/gemini-3.8-flash")).toBe("openrouter");
    const server = (providers: Provider[]) =>
        remoteModel("gemini-3.8-flash", {
            providers,
            model: "openrouter/free",
        });
    expect(server(["openrouter"])).toBe("openrouter/free");
    expect(server(["openrouter", "gemini"])).toBe("gemini-3.8-flash");
});

it("only offers the models with a free tier", () => {
    const models = freeTierModels([
        "gemini-3.5-flash-lite",
        "gemini-4-carbon",
        "gemini-3.1-pro-preview",
        "gemini-helium",
    ]);
    expect(models.map((m) => m.id)).toEqual([
        "gemini-helium",
        "gemini-3.5-flash-lite",
    ]);
    expect(models[0]!.compat).toMatchObject({ thinkingConfig: "level" });
});

it("keeps a key once Google has taken it", async () => {
    const account = createAccount();
    await expect(account.useKey("another-key")).rejects.toThrow(/take this/);
    expect(account.state().status).toBe("none");

    await account.useKey(GOOD);
    expect(account.state().status).toBe("ready");
    expect(account.known().map((m) => m.id)).toEqual([
        "gemini-3.8-flash",
        "gemini-3.5-flash-lite",
    ]);
    expect(account.firstModel()).toBe("gemini-3.5-flash-lite");
    account.failed(429, "RESOURCE_EXHAUSTED");
    expect(account.key()).toBe(GOOD);
    account.failed(400, INVALID);
    expect(account.state()).toEqual({
        status: "none",
        error: "Google no longer takes this key",
    });
    expect(asked.every((a) => !a.url.includes(GOOD))).toBe(true);
});

it("adds the key to what Pi asks, and drops it once refused", async () => {
    let key: string | null = GOOD;
    const bridge = new Bridge(
        {
            replay: () => null,
            geminiKey: () => key,
            geminiFailed: (_status: number, body: string) => {
                if (body === INVALID) key = null;
            },
        } as unknown as BridgeHandlers,
        { openrouter: "", chatgpt: "", gemini: url, groq: "" },
    );
    const bridgeUrl = await bridge.start();
    bridge.admit("pass", "session");
    const ask = (path: string, token = "pass") =>
        fetch(`${bridgeUrl}/gemini/models/${path}`, {
            method: "POST",
            headers: { "x-goog-api-key": token },
            body: "{}",
        });
    const model = "gemini-3.8-flash:streamGenerateContent";

    expect((await ask(model, "other")).status).toBe(401);
    expect((await ask("gemini-3.8-flash:other")).status).not.toBe(200);
    expect(asked).toEqual([]);

    expect(await (await ask(`${model}?alt=sse`)).text()).toBe(answer.body);
    expect(asked).toEqual([
        { url: `/models/${model}?alt=sse`, key: GOOD, body: "{}" },
    ]);

    answer = { status: 429, body: "RESOURCE_EXHAUSTED" };
    expect((await ask(model)).status).toBe(429);
    expect(key).toBe(GOOD);

    answer = { status: 400, body: INVALID };
    expect(await (await ask(model)).text()).toBe(INVALID);
    expect(key).toBeNull();
    expect((await ask(model)).status).toBe(401);
});
