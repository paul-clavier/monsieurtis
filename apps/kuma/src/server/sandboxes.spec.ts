import type { ToSandbox } from "#shared/sandbox-protocol";
import { assemble, pieces } from "#shared/sandbox-protocol";
import { EventEmitter } from "node:events";
import { existsSync, mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import type { WebSocket } from "ws";
import { isOpenPath, isSessionFile, Sandboxes } from "./sandboxes";

class Socket extends EventEmitter {
    OPEN = 1;
    readyState = 1;
    said: ToSandbox[] = [];
    send = assemble<ToSandbox>((message) => this.said.push(message));
    close = vi.fn();
}

const setUp = () => {
    const sessions = mkdtempSync(join(tmpdir(), "kuma-server-"));
    const passes: string[] = [];
    const read = vi.fn((_: string, names: string[]) =>
        Object.fromEntries(names.map((name) => [name, "AAAA"])),
    );
    const onTerminal = vi.fn();
    const sandboxes = new Sandboxes({
        machines: {
            start: ({ env }) => {
                passes.push(env.KUMA_PASS);
                return Promise.resolve("machine");
            },
            stop: () => Promise.resolve(),
        },
        url: "ws://server.test",
        bridge: () => "http://bridge.test",
        sessions,
        attachments: { names: () => ["a.txt", "b.txt"], read },
        onTerminal,
    });
    const launch = (id: string, piFile: string | null = null) => {
        const onExit = vi.fn();
        const link = sandboxes.launch(
            { id, piFile, parentId: null },
            { args: [id], env: {}, files: {}, token: "token" },
            { onOutput: vi.fn(), onErrors: vi.fn(), onExit },
        );
        return { ...link, onExit };
    };
    const connect = async () => {
        await vi.waitFor(() => expect(passes).toHaveLength(1));
        const socket = new Socket();
        sandboxes.connect(passes.shift(), socket as unknown as WebSocket);
        const hear = (message: object) =>
            pieces(message as never).forEach((p) => socket.emit("message", p));
        return { socket, hear, types: () => socket.said.map((m) => m.type) };
    };
    return { sandboxes, sessions, launch, connect, read, onTerminal };
};

it("sends the attachments that a sandbox asks for, and only its own", async () => {
    const { launch, connect, read } = setUp();
    launch("one");
    const { hear, socket, types } = await connect();
    expect(types()).toEqual(["attachments", "start"]);
    expect(read).not.toHaveBeenCalled();
    hear({ type: "want", names: ["b.txt", "../../kuma.db"] });
    expect(read).toHaveBeenCalledExactlyOnceWith("one", ["b.txt"]);
    expect(socket.said.at(-1)).toEqual({
        type: "attach",
        files: { "b.txt": "AAAA" },
    });
});

it("doesn't start a Pi that was stopped before its sandbox was there", async () => {
    const { launch, connect } = setUp();
    const first = launch("one");
    first.write("first");
    first.kill();
    expect(first.onExit).toHaveBeenCalled();
    launch("one").write("second");
    const { socket, types } = await connect();
    expect(types()).toEqual(["attachments", "start", "input"]);
    expect(socket.said.at(-1)).toMatchObject({ text: "second" });
});

it("keeps nothing of what a sandbox says once it is closed", async () => {
    const { sandboxes, sessions, launch, connect } = setUp();
    launch("one");
    const { hear } = await connect();
    const part = { type: "session", name: "x_one.jsonl", at: 0, data: "AAAA" };
    hear(part);
    expect(existsSync(join(sessions, "x_one.jsonl"))).toBe(true);
    void sandboxes.close("one");
    hear({ ...part, name: "y_one.jsonl" });
    expect(readdirSync(sessions)).toEqual(["x_one.jsonl"]);
});

it("ends a sandbox that writes where it shouldn't, and no more", async () => {
    for (const bad of [
        { name: "x_two.jsonl", at: 0 },
        { name: "../x_one.jsonl", at: 0 },
        { name: "x_one.jsonl", at: 1e12 },
    ]) {
        const { launch, connect } = setUp();
        const { onExit } = launch("one");
        const { hear } = await connect();
        hear({ type: "session", data: "AAAA", ...bad });
        expect(onExit).toHaveBeenCalledWith("Unexpected file from the sandbox");
    }
    expect(isSessionFile("..", "one")).toBe(false);
    expect(isSessionFile("x_one.jsonl", "one")).toBe(true);
});

it("takes no message without an end from a sandbox, but sends long ones", () => {
    const long = pieces({ type: "input", text: "x".repeat(3 * 1024 * 1024) });
    const heard: ToSandbox[] = [];
    long.forEach(assemble<ToSandbox>((m) => heard.push(m)));
    expect(heard).toHaveLength(1);
    const limited = assemble(() => undefined, 2 * 1024 * 1024);
    expect(() => long.forEach(limited)).toThrow("too long");
});

it("survives a conversation that can't be read", async () => {
    const { launch, connect } = setUp();
    const { onExit } = launch("one", tmpdir());
    await connect();
    expect(onExit).toHaveBeenCalledWith(expect.stringContaining("EISDIR"));
});

it("ends a terminal that only prints", async () => {
    const { sandboxes, connect, onTerminal } = setUp();
    sandboxes.openTerminal({ id: "one", piFile: null, parentId: null }, 80, 24);
    const { hear } = await connect();
    // Its own timer is a real one: what counts is when it is put off.
    const now = Date.now();
    const clock = vi.spyOn(Date, "now").mockReturnValue(now + 59 * 60_000);
    const put = vi.spyOn(
        setTimeout(() => undefined, 0).constructor.prototype as NodeJS.Timeout,
        "refresh",
    );
    hear({ type: "terminal", data: "x" });
    expect(put).toHaveBeenCalledTimes(1);
    clock.mockReturnValue(now + 61 * 60_000);
    hear({ type: "terminal", data: "x" });
    expect(put).toHaveBeenCalledTimes(1);
    expect(onTerminal).toHaveBeenCalledTimes(2);
    sandboxes.writeTerminal("one", "k");
    expect(put).toHaveBeenCalledTimes(2);
    put.mockRestore();
    clock.mockRestore();
    sandboxes.closeTerminal("one");
});

it("lets a sandbox ask for answers of models, and nothing else of theirs", () => {
    for (const path of [
        "/openrouter/chat/completions",
        "/groq/chat/completions",
        "/chatgpt/responses",
        "/gemini/models/gemini-3.8-flash:streamGenerateContent?alt=sse",
    ])
        expect(isOpenPath(path), path).toBe(true);
    for (const path of [
        "/gemini/models",
        "/gemini/../session/call",
        "/gemini/models/a:streamGenerateContent?alt=sse&key=x",
        "/groq/models",
        "/mcp",
    ])
        expect(isOpenPath(path), path).toBe(false);
});
