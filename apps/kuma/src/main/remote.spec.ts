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
const setUp = async (
    account: { user: string; token: string } | null,
    server: { version: number; sessions: { id: string; status: string }[] } = {
        version: REMOTE_VERSION,
        sessions: [],
    },
    updates = true,
) => {
    const told: string[] = [];
    let secret: string | null = null;
    let reachable = true;
    const chatgpt = {
        signIn: vi.fn(),
        cancel: vi.fn(),
        state: () => ({
            status: secret ? ("ready" as const) : ("none" as const),
            error: null,
        }),
        secret: () => secret,
        handedOver: () => (secret = null),
    };
    let status = 204;
    const gateway = await serve(({ method, url, headers }) => {
        told.push(`${method} ${url} ${headers.authorization}`);
        return { status };
    });
    const url = await serve((request) => ({
        status: request.url === "/chatgpt" && !reachable ? 500 : 200,
        body:
            request.url === "/api/getState"
                ? { version: server.version, linkToken: "link" }
                : request.url === "/api/listSessions"
                  ? server.sessions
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
    const deploy = vi.fn(
        async (_: unknown, beforeSwitch: () => Promise<void>) => {
            await beforeSwitch();
            server.version = REMOTE_VERSION;
            return { url, key: "key", dataKey: "data" };
        },
    );
    const remote = new Remote({
        store,
        gateway,
        usage: vi.fn(),
        account: () => Promise.resolve(account),
        setup: vi.fn(),
        changed: vi.fn(),
        push: vi.fn(),
        deploy,
        updates,
        chatgpt,
        delete: vi.fn(),
    });
    closing.push(() => remote.close());
    const signOut = vi.fn();
    const api = remote.join({ signOut } as never);
    return {
        told,
        remote,
        api,
        signOut,
        deploy,
        chatgpt,
        /** The browser came back. */
        signedIn: () => (secret = "tokens"),
        reach: (can: boolean) => (reachable = can),
        fail: () => (status = 500),
    };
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

it("updates an older server by itself, and leaves a current one", async () => {
    const older = await setUp(null, { version: 1, sessions: [] });
    await older.remote.connect();
    await vi.waitFor(() =>
        expect(older.remote.state()).toMatchObject({
            status: "ready",
            outdated: false,
        }),
    );
    await older.remote.connect();
    expect(older.deploy).toHaveBeenCalledOnce();

    const current = await setUp(null);
    await current.remote.connect();
    expect(current.deploy).not.toHaveBeenCalled();

    const fromCode = await setUp(null, { version: 1, sessions: [] }, false);
    await fromCode.remote.connect();
    expect(fromCode.deploy).not.toHaveBeenCalled();
    expect(fromCode.remote.state().outdated).toBe(true);
});

it("doesn't update a server where a session runs, even one just started", async () => {
    const running = { id: "a", status: "running" };
    const server = { version: 1, sessions: [running] };
    const { remote, deploy } = await setUp(null, server);
    await remote.connect();
    expect(deploy).not.toHaveBeenCalled();

    server.sessions = [];
    deploy.mockImplementationOnce(async (_, beforeSwitch) => {
        server.sessions = [running];
        await beforeSwitch();
        throw new Error("Went on");
    });
    await remote.connect();
    await vi.waitFor(() =>
        expect(remote.state()).toMatchObject({
            status: "ready",
            error: null,
            outdated: true,
        }),
    );

    // One that waits for the user goes on after it.
    server.sessions = [{ id: "a", status: "waiting" }];
    await remote.connect();
    await vi.waitFor(() => expect(remote.state().outdated).toBe(false));
    expect(deploy).toHaveBeenCalledTimes(2);
});

it("says why an update failed, and doesn't try again by itself", async () => {
    const { remote, deploy } = await setUp(null, { version: 1, sessions: [] });
    deploy.mockRejectedValue(new Error("Modal failed"));
    await remote.connect();
    await vi.waitFor(() =>
        expect(remote.state()).toMatchObject({
            status: "ready",
            error: "Modal failed",
            outdated: true,
        }),
    );
    await remote.connect();
    expect(deploy).toHaveBeenCalledOnce();
});

it("hands a ChatGPT sign-in over, and keeps it until the server has it", async () => {
    const { remote, chatgpt, signedIn, reach } = await setUp(null);
    await expect(remote.connectChatGpt()).rejects.toThrow("isn't ready");
    await remote.connect();
    await remote.connectChatGpt();
    expect(chatgpt.signIn).toHaveBeenCalledOnce();

    reach(false);
    signedIn();
    await expect(remote.handOver()).rejects.toThrow();
    expect(chatgpt.secret()).toBe("tokens");
    expect(remote.state().chatgpt.status).toBe("waiting");

    reach(true);
    await remote.connect();
    await vi.waitFor(() => expect(chatgpt.secret()).toBeNull());
    expect(remote.state().chatgpt.status).toBe("ready");

    await remote.disconnectChatGpt();
    expect(remote.state().chatgpt.status).toBe("none");
});
