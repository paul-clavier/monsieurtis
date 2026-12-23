import { createServer } from "node:http";

const TIMEOUT_MS = 5 * 60_000;

const page = (message: string) =>
    `<!doctype html><meta charset="utf-8"><title>Kuma</title><body style="font:16px system-ui;display:grid;place-items:center;height:90vh">${message}</body>`;

/**
 * Listens on this computer for the one redirect that ends a browser sign-in,
 * and returns its parameters. `state` is what tells it from any other request.
 */
export const listenForRedirect = async (
    port: number,
    path: string,
    state: string,
): Promise<{ result: Promise<URLSearchParams>; cancel: () => void }> => {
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
        if (url.pathname !== path || url.searchParams.get("state") !== state) {
            response.writeHead(404).end(page("Not found"));
            return;
        }
        const failed = url.searchParams.has("error");
        response.end(
            page(failed ? "Sign-in failed" : "Signed in. Back to Kuma."),
        );
        stop();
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
        server.close();
    };
    const cancel = () => {
        stop();
        reject(new Error("Sign-in cancelled"));
    };
    const timer = setTimeout(cancel, TIMEOUT_MS);
    await new Promise<void>((ready, failed) => {
        server.once("error", (error) => {
            clearTimeout(timer);
            failed(error);
        });
        server.listen(port, "127.0.0.1", ready);
    });
    return { result, cancel };
};
