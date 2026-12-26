import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { createServer as createSocketServer } from "node:net";

const TIMEOUT_MS = 5 * 60_000;

const page = (message: string) =>
    `<!doctype html><meta charset="utf-8"><title>Kuma</title><body style="font:16px system-ui;display:grid;place-items:center;height:90vh">${message}</body>`;

/** The user gave up, or started another sign-in. */
export class SignInCancelled extends Error {}

/** A port nothing listens on. */
export const freePort = () =>
    new Promise<number>((resolve, reject) => {
        const server = createSocketServer();
        server.once("error", reject);
        server.listen(0, "127.0.0.1", () => {
            const { port } = server.address() as AddressInfo;
            server.close(() => resolve(port));
        });
    });

export const isFree = (port: number) =>
    new Promise<boolean>((resolve) => {
        const server = createSocketServer();
        server.once("error", () => resolve(false));
        server.listen(port, "127.0.0.1", () =>
            server.close(() => resolve(true)),
        );
    });

/**
 * Listens on this computer for the one redirect that ends a browser sign-in,
 * and returns its parameters. `state` is what tells it from any other request; `null` when
 * `path` does.
 */
export const listenForRedirect = async (
    port: number,
    path: string,
    state: string | null,
): Promise<{
    result: Promise<URLSearchParams>;
    cancel: () => Promise<void>;
}> => {
    let resolve!: (params: URLSearchParams) => void;
    let reject!: (error: Error) => void;
    const result = new Promise<URLSearchParams>((res, rej) => {
        resolve = res;
        reject = rej;
    });
    // Whoever started the sign-in may have given up on it.
    result.catch(() => undefined);

    const server = createServer((request, response) => {
        const url = new URL(request.url ?? "/", `http://localhost:${port}`);
        response.setHeader("Content-Type", "text/html; charset=utf-8");
        response.setHeader("Connection", "close");
        if (
            url.pathname !== path ||
            (state !== null && url.searchParams.get("state") !== state)
        ) {
            response.writeHead(404).end(page("Not found"));
            return;
        }
        const failed = url.searchParams.has("error");
        response.end(
            page(failed ? "Sign-in failed" : "You can go back to Kuma."),
        );
        void stop();
        if (failed)
            reject(
                new Error(
                    url.searchParams.get("error_description") ??
                        url.searchParams.get("error")!,
                ),
            );
        else resolve(url.searchParams);
    });
    const stop = () => {
        clearTimeout(timer);
        return new Promise<void>((closed) => server.close(() => closed()));
    };
    /** Resolves once the port is free for another sign-in. */
    const cancel = () => {
        reject(new SignInCancelled("Sign-in cancelled"));
        server.closeAllConnections();
        return stop();
    };
    const timer = setTimeout(() => void cancel(), TIMEOUT_MS);
    await new Promise<void>((ready, failed) => {
        server.once("error", (error) => {
            clearTimeout(timer);
            failed(error);
        });
        server.listen(port, "127.0.0.1", ready);
    });
    return { result, cancel };
};
