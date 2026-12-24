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

const MAX_BODY = 50 * 1024 * 1024;

export interface BridgeHandlers {
    /** The answer to give instead of asking a model, if there is one. */
    replay: (sessionId: string, body: Record<string, unknown>) => string | null;
    openrouterKey: () => string | null;
    openrouterRequest: (body: Record<string, unknown>) => object;
    openrouterAnswered: (ok: boolean) => void;
    /** OpenRouter refused the key. */
    openrouterRefused: () => void;
    /** Another token than the one OpenAI `refused`, if any. */
    chatgptToken: (refused?: string) => Promise<string | null>;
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
    ) => Promise<string | null>;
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
        private readonly urls: Record<"openrouter" | "chatgpt", string>,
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
        const token = /^Bearer (.+)$/.exec(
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
            return this.chatgpt(request, response, abort.signal);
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
                const refused = await this.handlers
                    .authorize(
                        sessionId,
                        body.name,
                        body.args ?? {},
                        abort.signal,
                    )
                    .catch((error: Error) => error.message);
                return json(
                    response,
                    200,
                    refused === null ? {} : { error: refused },
                );
            }
            default:
                return json(response, 404, { error: "Not found" });
        }
    }

    private async openrouter(
        sessionId: string,
        request: IncomingMessage,
        response: ServerResponse,
        signal: AbortSignal,
    ) {
        const body = JSON.parse(
            (await readBody(request, MAX_BODY)).toString(),
        ) as Record<string, unknown>;
        const replay = this.handlers.replay(sessionId, body);
        if (replay !== null) {
            response.writeHead(200, { "Content-Type": "text/event-stream" });
            return void response.end(replay);
        }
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
        request: IncomingMessage,
        response: ServerResponse,
        signal: AbortSignal,
    ) {
        const body = JSON.stringify(
            planRequest(
                JSON.parse(
                    (await readBody(request, MAX_BODY)).toString(),
                ) as Record<string, unknown>,
            ),
        );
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
}

const signInFirst = (response: ServerResponse, provider: Provider) =>
    json(response, 401, {
        error: {
            message: `Sign in to ${PROVIDER_NAMES[provider]} in Settings.`,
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

const json = (response: ServerResponse, status: number, body: unknown) => {
    response.writeHead(status, { "Content-Type": "application/json" });
    response.end(JSON.stringify(body));
};
