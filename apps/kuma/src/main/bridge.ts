/**
 * What a session's process can reach in Kuma, on this computer only: its
 * tools, and the models. Each process has a token of its own, and the real
 * sign-in is added here, so neither the process nor a command it runs ever
 * holds it.
 */
import type { Provider } from "#shared/models";
import { PROVIDER_NAMES } from "#shared/models";
import type { IncomingMessage, ServerResponse } from "node:http";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { Readable } from "node:stream";
import type { ReadableStream } from "node:stream/web";
import { planRequest } from "./chatgpt-account";
import type { Verdict } from "./connectors/hub";
import type { AnswerFormat } from "./parked";

/** What Pi asks of Gemini, and nothing else of Google's API. */
export const GEMINI_PATH =
    /^\/gemini(\/models\/[\w.-]+:streamGenerateContent)$/;

const MAX_BODY = 50 * 1024 * 1024;

export interface BridgeHandlers {
    /** The answer to give instead of asking a model, if there is one. */
    replay: (
        sessionId: string,
        body: Record<string, unknown>,
        format: AnswerFormat,
    ) => string | null;
    openrouterKey: () => string | null;
    openrouterRequest: (body: Record<string, unknown>) => object;
    openrouterAnswered: (ok: boolean) => void;
    /** OpenRouter refused the key. */
    openrouterRefused: () => void;
    /** Another token than the one OpenAI `refused`, if any. */
    chatgptToken: (refused?: string) => Promise<string | null>;
    geminiKey: () => string | null;
    /** What Google answered instead of a model: maybe that the key is gone. */
    geminiFailed: (status: number, body: string) => void;
    groqKey: () => string | null;
    groqRequest: (body: Record<string, unknown>) => object;
    /** Its headers say what is left of the limits. */
    groqAnswered: (model: string, headers: Headers) => void;
    groqFailed: (status: number, body: string) => void;
    /** The same tools, for Claude Code: it speaks MCP. */
    mcp: (
        sessionId: string,
        request: IncomingMessage,
        response: ServerResponse,
        signal: AbortSignal,
    ) => Promise<void>;
    tools: (sessionId: string) => unknown;
    call: (
        sessionId: string,
        name: string,
        args: Record<string, unknown>,
        signal: AbortSignal,
    ) => Promise<string>;
    authorize: (
        sessionId: string,
        name: string,
        args: Record<string, unknown>,
        signal: AbortSignal,
    ) => Promise<Verdict>;
}

export const readBody = async (
    request: IncomingMessage,
    limit: number,
): Promise<Buffer> => {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of request as AsyncIterable<Buffer>) {
        size += chunk.length;
        if (size > limit) throw new Error("Too large");
        chunks.push(chunk);
    }
    return Buffer.concat(chunks);
};

export class Bridge {
    private readonly tokens = new Map<string, string>();
    private url = "";

    constructor(
        private readonly handlers: BridgeHandlers,
        private readonly urls: Record<
            "openrouter" | "chatgpt" | "gemini" | "groq",
            string
        >,
    ) {}

    async start(): Promise<string> {
        const server = createServer((request, response) => {
            this.handle(request, response).catch((error: Error) => {
                if (!response.headersSent)
                    json(response, 500, { error: error.message });
                else response.destroy();
            });
        });
        server.requestTimeout = 0;
        await new Promise<void>((resolve, reject) => {
            server.once("error", reject);
            server.listen(0, "127.0.0.1", resolve);
        });
        this.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
        return this.url;
    }

    admit(token: string, sessionId: string) {
        this.tokens.set(token, sessionId);
    }

    revoke(token: string) {
        this.tokens.delete(token);
    }

    private async handle(request: IncomingMessage, response: ServerResponse) {
        // Google's library has a header of its own for the key.
        const googleKey = request.headers["x-goog-api-key"];
        const token =
            typeof googleKey === "string"
                ? googleKey
                : /^Bearer (.+)$/.exec(
                      request.headers.authorization ?? "",
                  )?.[1];
        const sessionId = token ? this.tokens.get(token) : undefined;
        if (!sessionId) return json(response, 401, { error: "Unauthorized" });

        const path = new URL(request.url ?? "/", this.url).pathname;
        const abort = new AbortController();
        response.on("close", () => abort.abort());

        if (
            path === "/openrouter/chat/completions" &&
            request.method === "POST"
        )
            return this.openrouter(sessionId, request, response, abort.signal);
        if (path === "/chatgpt/responses" && request.method === "POST")
            return this.chatgpt(sessionId, request, response, abort.signal);
        if (path === "/groq/chat/completions" && request.method === "POST")
            return this.groq(sessionId, request, response, abort.signal);
        const gemini = GEMINI_PATH.exec(path)?.[1];
        if (gemini && request.method === "POST")
            return this.gemini(
                sessionId,
                gemini,
                request,
                response,
                abort.signal,
            );
        if (path === "/mcp")
            return this.handlers.mcp(
                sessionId,
                request,
                response,
                abort.signal,
            );
        const body = JSON.parse(
            (await readBody(request, MAX_BODY)).toString() || "{}",
        ) as { name: string; args?: Record<string, unknown> };
        switch (path) {
            case "/session/tools":
                return json(response, 200, this.handlers.tools(sessionId));
            case "/session/call":
                return this.handlers
                    .call(sessionId, body.name, body.args ?? {}, abort.signal)
                    .then(
                        (text) => json(response, 200, { text }),
                        (error: Error) =>
                            json(response, 200, { error: error.message }),
                    );
            case "/session/authorize": {
                const verdict = await this.handlers
                    .authorize(
                        sessionId,
                        body.name,
                        body.args ?? {},
                        abort.signal,
                    )
                    .catch((error: Error) => ({ error: error.message }));
                return json(response, 200, verdict);
            }
            default:
                return json(response, 404, { error: "Not found" });
        }
    }

    /** What the session asks its model. `null`: it was given a known answer. */
    private async asked(
        sessionId: string,
        request: IncomingMessage,
        response: ServerResponse,
        format: AnswerFormat,
    ): Promise<Record<string, unknown> | null> {
        const body = JSON.parse(
            (await readBody(request, MAX_BODY)).toString(),
        ) as Record<string, unknown>;
        const replay = this.handlers.replay(sessionId, body, format);
        if (replay === null) return body;
        response.writeHead(200, { "Content-Type": "text/event-stream" });
        response.end(replay);
        return null;
    }

    private async openrouter(
        sessionId: string,
        request: IncomingMessage,
        response: ServerResponse,
        signal: AbortSignal,
    ) {
        const body = await this.asked(
            sessionId,
            request,
            response,
            "completions",
        );
        if (!body) return;
        const key = this.handlers.openrouterKey();
        if (!key) return signInFirst(response, "openrouter");
        const upstream = await post(
            `${this.urls.openrouter}/chat/completions`,
            { Authorization: `Bearer ${key}`, "X-Title": "Kuma" },
            JSON.stringify(this.handlers.openrouterRequest(body)),
            signal,
        );
        this.handlers.openrouterAnswered(upstream.ok);
        pass(upstream, response);
        if (upstream.status === 401) this.handlers.openrouterRefused();
    }

    private async chatgpt(
        sessionId: string,
        request: IncomingMessage,
        response: ServerResponse,
        signal: AbortSignal,
    ) {
        const asked = await this.asked(
            sessionId,
            request,
            response,
            "responses",
        );
        if (!asked) return;
        const body = JSON.stringify(planRequest(asked));
        const send = (token: string) =>
            post(
                `${this.urls.chatgpt}/responses`,
                { Authorization: `Bearer ${token}` },
                body,
                signal,
            );
        const token = await this.handlers.chatgptToken();
        if (!token) return signInFirst(response, "chatgpt");
        let upstream = await send(token);
        if (upstream.status === 401) {
            const renewed = await this.handlers.chatgptToken(token);
            if (!renewed) return signInFirst(response, "chatgpt");
            upstream = await send(renewed);
        }
        pass(upstream, response);
    }

    private async gemini(
        sessionId: string,
        path: string,
        request: IncomingMessage,
        response: ServerResponse,
        signal: AbortSignal,
    ) {
        const body = await this.asked(sessionId, request, response, "gemini");
        if (!body) return;
        const key = this.handlers.geminiKey();
        if (!key) return keyFirst(response, "gemini");
        const upstream = await post(
            `${this.urls.gemini}${path}?alt=sse`,
            { "x-goog-api-key": key },
            JSON.stringify(body),
            signal,
        );
        await passOrFail(upstream, response, this.handlers.geminiFailed);
    }

    private async groq(
        sessionId: string,
        request: IncomingMessage,
        response: ServerResponse,
        signal: AbortSignal,
    ) {
        const body = await this.asked(
            sessionId,
            request,
            response,
            "completions",
        );
        if (!body) return;
        const key = this.handlers.groqKey();
        if (!key) return keyFirst(response, "groq");
        const upstream = await post(
            `${this.urls.groq}/chat/completions`,
            { Authorization: `Bearer ${key}` },
            JSON.stringify(this.handlers.groqRequest(body)),
            signal,
        );
        this.handlers.groqAnswered(String(body.model), upstream.headers);
        await passOrFail(upstream, response, this.handlers.groqFailed);
    }
}

const signInFirst = (response: ServerResponse, provider: Provider) =>
    json(response, 401, {
        error: {
            message: `Sign in to ${PROVIDER_NAMES[provider]} in Settings.`,
        },
    });

const keyFirst = (response: ServerResponse, provider: Provider) =>
    json(response, 401, {
        error: {
            message: `Add your ${PROVIDER_NAMES[provider]} key in Settings.`,
        },
    });

const post = (
    url: string,
    headers: Record<string, string>,
    body: string,
    signal: AbortSignal,
) =>
    fetch(url, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body,
        signal,
    });

/** Answers Pi with what the provider answers, as it comes. */
const pass = (upstream: Response, response: ServerResponse) => {
    const headers: Record<string, string> = {};
    for (const name of [
        "content-type",
        "retry-after",
        "request-id",
        "x-request-id",
    ]) {
        const value = upstream.headers.get(name);
        if (value) headers[name] = value;
    }
    response.writeHead(upstream.status, headers);
    if (!upstream.body) return void response.end();
    const stream = Readable.fromWeb(upstream.body as ReadableStream);
    stream.on("error", () => response.destroy());
    stream.pipe(response);
};

/** The same, and has `failed` read an error first. */
const passOrFail = async (
    upstream: Response,
    response: ServerResponse,
    failed: (status: number, body: string) => void,
) => {
    if (!upstream.ok) failed(upstream.status, await upstream.clone().text());
    pass(upstream, response);
};

const json = (response: ServerResponse, status: number, body: unknown) => {
    response.writeHead(status, { "Content-Type": "application/json" });
    response.end(JSON.stringify(body));
};
