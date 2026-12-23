/**
 * What a session's Pi process can reach in Kuma, on this computer only: its
 * tools, and Groq. Each process has a token of its own, and the Groq key is
 * added here, so neither the process nor a command it runs ever holds it.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { Readable } from "node:stream";
import type { ReadableStream } from "node:stream/web";

const MAX_BODY = 50 * 1024 * 1024;

export interface BridgeHandlers {
    groqKey: () => string | null;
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
        private readonly groqUrl: string,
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

        if (path === "/groq/chat/completions" && request.method === "POST")
            return this.groq(request, response, abort.signal);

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

    private async groq(
        request: IncomingMessage,
        response: ServerResponse,
        signal: AbortSignal,
    ) {
        const key = this.handlers.groqKey();
        if (!key)
            return json(response, 401, {
                error: { message: "Add your Groq key in Settings." },
            });
        const upstream = await fetch(`${this.groqUrl}/chat/completions`, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${key}`,
                "Content-Type": "application/json",
            },
            body: new Uint8Array(await readBody(request, MAX_BODY)),
            signal,
        });
        const headers: Record<string, string> = {};
        for (const name of ["content-type", "retry-after"]) {
            const value = upstream.headers.get(name);
            if (value) headers[name] = value;
        }
        response.writeHead(upstream.status, headers);
        if (!upstream.body) return void response.end();
        const stream = Readable.fromWeb(upstream.body as ReadableStream);
        stream.on("error", () => response.destroy());
        stream.pipe(response);
    }
}

const json = (response: ServerResponse, status: number, body: unknown) => {
    response.writeHead(status, { "Content-Type": "application/json" });
    response.end(JSON.stringify(body));
};
