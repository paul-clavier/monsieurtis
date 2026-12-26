import { REMOTE_VERSION } from "#shared/remote";
import { mkdtempSync } from "node:fs";
import type { IncomingMessage } from "node:http";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { Remote } from "./remote";
import { Store } from "./store";

const closing: (() => void)[] = [];
afterEach(() => closing.splice(0).forEach((close) => close()));

const serve = async (
    answer: (request: IncomingMessage) => { status: number; body?: unknown },
) => {
    const server = createServer((request, response) => {
        const { status, body } = answer(request);
        response.writeHead(status).end(body && JSON.stringify(body));
    });
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    closing.push(() => server.close());
    return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
};

/** A server at Modal and the gateway, and what the gateway was told. */
const setUp = async (account: { user: string; token: string } | null) => {
    const told: string[] = [];
    let status = 204;
    const gateway = await serve(({ method, url, headers }) => {
        told.push(`${method} ${url} ${headers.authorization}`);
        return { status };
    });
    const url = await serve((request) => ({
        status: 200,
        body:
            request.url === "/api/getState"
                ? { version: REMOTE_VERSION, linkToken: "link" }
                : [],
    }));
    const store = new Store(
        join(mkdtempSync(join(tmpdir(), "kuma-")), "kuma.db"),
        {
            encrypt: (text) => Buffer.from(text),
            decrypt: (data) => Buffer.from(data).toString(),
        },
    );
    store.setSecret("remote", JSON.stringify({ url, key: "key" }));
    const remote = new Remote({
        store,
        gateway,
        usage: vi.fn(),
        account: () => Promise.resolve(account),
        setup: vi.fn(),
        changed: vi.fn(),
        push: vi.fn(),
        deploy: vi.fn(),
        delete: vi.fn(),
    });
    closing.push(() => remote.close());
    const signOut = vi.fn();
    const api = remote.join({ signOut } as never);
    return { told, remote, api, signOut, fail: () => (status = 500) };
};

it("links its server to the account once, and unlinks it", async () => {
    const { told, remote, api, signOut } = await setUp({
        user: "ann",
        token: "mine",
    });
    await remote.connect();
    await vi.waitFor(() =>
        expect(told).toEqual(["PUT /servers/link Bearer mine"]),
    );
    await remote.connect();
    await api.signOut();
    expect(told.slice(1)).toEqual(["DELETE /servers/link Bearer mine"]);
    expect(signOut).toHaveBeenCalledOnce();
});

it("works without an account, and tells the gateway nothing", async () => {
    const { told, remote } = await setUp(null);
    await remote.connect();
    expect(remote.state().status).toBe("ready");
    expect(told).toEqual([]);
});

it("signs out even when the gateway can't be told, and says it", async () => {
    const { remote, api, signOut, fail } = await setUp({
        user: "ann",
        token: "mine",
    });
    await remote.connect();
    fail();
    await expect(api.signOut()).rejects.toThrow("may go on");
    expect(signOut).toHaveBeenCalledOnce();
});
