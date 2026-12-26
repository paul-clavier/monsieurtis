import { randomBytes } from "node:crypto";
import {
    appendFileSync,
    existsSync,
    mkdtempSync,
    readFileSync,
    utimesSync,
    writeFileSync,
} from "node:fs";
import type { Server } from "node:http";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const folder = vi.hoisted(() => ({ sessions: "" }));
vi.mock("./paths", () => ({ paths: folder }));

const { KEPT_HERE, SessionSync } = await import("./session-sync");
const { Store } = await import("./store");

const line = (role: string, text: string, id: string, parentId?: string) =>
    `${JSON.stringify({ type: "message", id, parentId: parentId ?? null, message: { role, content: [{ type: "text", text }] } })}\n`;

let server: Server;
let url = "";
interface File {
    /** By offset. */
    parts: Map<number, Buffer>;
    details: Buffer | null;
    tag: string | null;
    deleted: boolean;
}
/** What the gateway holds. */
let files: Map<string, File>;
let proof: Buffer | null;
let tags = 0;
/** The parts it took: where, and how large. */
let taken: { id: string; offset: number; size: number }[];
/** It takes the next part, but its answer is lost. */
let losesAnswer = false;

const endOf = ({ parts }: File) =>
    Math.max(0, ...[...parts].map(([at, data]) => at + data.length));

beforeEach(async () => {
    files = new Map();
    proof = null;
    taken = [];
    losesAnswer = false;
    server = createServer((request, response) => {
        const chunks: Buffer[] = [];
        request.on("data", (chunk: Buffer) => chunks.push(chunk));
        request.on("end", () => {
            const body = Buffer.concat(chunks);
            const [, , id = "", kind, at] = request.url!.split("/");
            const { method } = request;
            const file = files.get(id);
            const answer = (status: number, message = "") =>
                response.writeHead(status).end(JSON.stringify({ message }));
            const describe = (name: string, known: File) => ({
                id: name,
                parts: [...known.parts.keys()],
                offset: endOf(known),
                detailsTag: known.tag,
                deleted: known.deleted,
            });
            if (request.headers.authorization !== "Bearer t")
                return answer(401);
            if (!id && method === "DELETE") {
                files.clear();
                proof = null;
                return response.writeHead(204).end();
            }
            if (!id)
                return response.end(
                    JSON.stringify({
                        hasKeyProof: proof !== null,
                        sessions: [...files].map(([name, known]) =>
                            describe(name, known),
                        ),
                    }),
                );
            if (id === "key-proof") {
                if (method === "PUT") proof = body;
                return response.end(proof);
            }
            if (method === "PATCH") {
                const offset = Number(request.headers["upload-offset"]);
                if (file?.deleted) return answer(410, "deleted");
                if (offset !== (file ? endOf(file) : 0))
                    return answer(409, "Another computer added to it");
                const known = file ?? {
                    parts: new Map<number, Buffer>(),
                    details: null,
                    tag: null,
                    deleted: false,
                };
                known.parts.set(offset, body);
                files.set(id, known);
                taken.push({ id, offset, size: body.length });
                if (losesAnswer) {
                    losesAnswer = false;
                    return answer(500);
                }
                return response.end(
                    JSON.stringify({ offset: offset + body.length }),
                );
            }
            if (!file) return answer(404);
            if (method === "DELETE") {
                files.set(id, {
                    parts: new Map(),
                    details: null,
                    tag: null,
                    deleted: true,
                });
                return response.writeHead(204).end();
            }
            if (method === "PUT") {
                file.details = body;
                file.tag = `"${++tags}"`;
                return response.end(JSON.stringify({ tag: file.tag }));
            }
            if (kind === "parts")
                return response.end(file.parts.get(Number(at)));
            if (kind === "details") return response.end(file.details);
            return response.end(JSON.stringify(describe(id, file)));
        });
    });
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterEach(() => server.close());

const computer = ({ idleMs = -1000 } = {}) => {
    const own = mkdtempSync(join(tmpdir(), "kuma-"));
    const store = new Store(":memory:", {
        encrypt: (text) => Buffer.from(text),
        decrypt: (data) => data.toString(),
    });
    const open = new Set<string>();
    let user = "me";
    const sync = new SessionSync({
        store,
        sessions: {
            isOpen: (id) => open.has(id),
            forget: () => undefined,
            remove: (id) => store.deleteSession(id),
        },
        url,
        account: () => Promise.resolve({ user, token: "t" }),
        changed: () => undefined,
        // Quiet at once.
        idleMs,
    });
    /** Each computer has its folder. */
    const on =
        <TArgs extends unknown[], TResult>(
            work: (...args: TArgs) => Promise<TResult>,
        ) =>
        (...args: TArgs) => {
            folder.sessions = own;
            return work(...args);
        };
    return {
        store,
        open,
        sync,
        run: on(() => sync.run()),
        turnOn: on(async (key?: string) => {
            const done = await sync.turnOn(key);
            // The first upload that it starts.
            if (done) await sync.run();
            return done;
        }),
        be: (other: string) => (user = other),
        add: (title: string, lines: string) => {
            const { id } = store.addSession({
                kind: "session",
                title,
                folder: null,
                profileId: "default",
                model: null,
                triggerId: null,
            });
            const piFile = join(own, `x_${id}.jsonl`);
            writeFileSync(piFile, lines);
            store.updateSession(id, { piFile });
            return { id, piFile };
        },
        fileOf: (id: string) => store.session(id)!.piFile!,
    };
};
const age = (file: string) => {
    const then = (Date.now() - KEPT_HERE) / 1000 - 60;
    utimesSync(file, then, then);
};
const hello = line("user", "The ferry", "a");

it("uploads a session once, and brings it to another computer", async () => {
    const one = computer();
    const { id } = one.add("Holidays", hello);
    await one.turnOn();
    expect([...files.keys()]).toEqual([id]);
    const { tag } = files.get(id)!;
    await one.run();
    expect(files.get(id)!.tag).toBe(tag);
    expect(taken).toHaveLength(1);

    const two = computer();
    expect(await two.turnOn()).toBe(false);
    await expect(two.turnOn("nonsense")).rejects.toThrow("copy it again");
    await two.turnOn(one.sync.recoveryKey());
    expect(two.store.session(id)).toMatchObject({ title: "Holidays" });
    expect(readFileSync(two.fileOf(id), "utf8")).toBe(hello);
    expect(two.store.searchSessions("ferry")).toHaveLength(1);

    // It goes on there, and comes back.
    appendFileSync(two.fileOf(id), line("assistant", "At 9", "b", "a"));
    await two.run();
    await one.run();
    expect(readFileSync(one.fileOf(id), "utf8")).toContain("At 9");
});

it("keeps a conversation here for 30 days, then fetches it when asked", async () => {
    const { store, sync, open, turnOn, run, add } = computer();
    const { id, piFile } = add("Old", hello);
    const recent = add("Recent", hello);
    age(piFile);
    await turnOn();
    await run();
    // The recovery key was never copied: this computer keeps everything.
    expect(existsSync(piFile)).toBe(true);
    sync.recoveryKey();
    open.add(id);
    await run();
    expect(existsSync(piFile)).toBe(true);
    open.clear();
    await run();
    expect(existsSync(piFile)).toBe(false);
    expect(existsSync(recent.piFile)).toBe(true);
    expect(store.session(id)?.title).toBe("Old");

    await sync.fetch(id);
    expect(readFileSync(piFile, "utf8")).toBe(hello);
    await run();
    expect(existsSync(piFile)).toBe(true);
});

it("never deletes the only copy", async () => {
    const { sync, turnOn, run, add } = computer();
    await turnOn();
    sync.recoveryKey();
    const { id, piFile } = add("Old", hello);
    age(piFile);
    // Something that isn't ours is in its place.
    const other = Buffer.from("not ours");
    files.set(id, {
        parts: new Map([[0, other]]),
        details: null,
        tag: null,
        deleted: false,
    });
    await expect(run()).rejects.toThrow();
    expect(existsSync(piFile)).toBe(true);
    expect([...files.get(id)!.parts.values()]).toEqual([other]);
});

it("loses nothing when a session went on on two computers", async () => {
    const one = computer();
    const { id } = one.add("Both", hello);
    await one.turnOn();
    const two = computer();
    await two.turnOn(one.sync.recoveryKey());
    appendFileSync(one.fileOf(id), line("user", "from one", "b", "a"));
    appendFileSync(two.fileOf(id), line("user", "from two", "c", "a"));
    await one.run();
    await expect(two.run()).rejects.toThrow("two computers");
    expect(two.sync.state().status).toBe("error");
    expect(readFileSync(two.fileOf(id), "utf8")).toContain("from two");
    await one.run();
    expect(readFileSync(one.fileOf(id), "utf8")).toContain("from one");
});

it("tells the other computers what was deleted", async () => {
    const one = computer();
    const { id } = one.add("Gone", hello);
    const kept = one.add("Went on", hello);
    await one.turnOn();
    const two = computer();
    await two.turnOn(one.sync.recoveryKey());
    appendFileSync(two.fileOf(kept.id), line("user", "more", "b", "a"));
    one.store.deleteSession(id);
    one.store.deleteSession(kept.id);
    await one.run();
    expect(files.get(id)!.deleted).toBe(true);
    // Something was added to one since.
    await expect(two.run()).rejects.toThrow("only here now");
    expect(two.store.session(id)).toBeNull();
    expect(readFileSync(two.fileOf(kept.id), "utf8")).toContain("more");
});

it("brings back a deleted session that went on elsewhere", async () => {
    const one = computer();
    const { id } = one.add("Went on", hello);
    await one.turnOn();
    const two = computer();
    await two.turnOn(one.sync.recoveryKey());
    appendFileSync(two.fileOf(id), line("user", "more", "b", "a"));
    await two.run();
    one.store.deleteSession(id);
    await one.run();
    expect(files.get(id)!.deleted).toBe(false);
    expect(readFileSync(one.fileOf(id), "utf8")).toContain("more");
});

it("sends only what is new, at the end of what is there", async () => {
    const { store, add, turnOn, run, fileOf } = computer();
    const { id } = add("Long", hello.repeat(500));
    await turnOn();
    const [first] = taken;
    expect(first).toMatchObject({ id, offset: 0 });
    appendFileSync(fileOf(id), line("assistant", "At 9", "b", "a"));
    await run();
    expect(taken).toHaveLength(2);
    expect(taken[1]!.offset).toBe(first!.size);
    expect(taken[1]!.size).toBeLessThan(250);
    // A new title is no new part.
    const { tag } = files.get(id)!;
    store.updateSession(id, { title: "Ferry times" });
    await run();
    expect(taken).toHaveLength(2);
    expect(files.get(id)!.tag).not.toBe(tag);
});

it("waits until a session is quiet for 10 minutes", async () => {
    const { store, add, turnOn, run } = computer({ idleMs: 10 * 60_000 });
    const { id, piFile } = add("Now", hello);
    await turnOn();
    expect(files.size).toBe(0);
    const at = (minutes: number) => {
        const then = Date.now() - minutes * 60_000;
        utimesSync(piFile, then / 1000, then / 1000);
        store.updateSession(id, { updatedAt: then });
    };
    at(9);
    await run();
    expect(files.size).toBe(0);
    at(11);
    await run();
    expect([...files.keys()]).toEqual([id]);
});

it("goes on after an upload whose answer was lost", async () => {
    const one = computer();
    await one.turnOn();
    // In several parts, the first of which stops in the middle of a line.
    const long = line("user", randomBytes(4_000_000).toString("hex"), "a");
    const { id } = one.add("Long", long);
    losesAnswer = true;
    await expect(one.run()).rejects.toThrow("500");
    const two = computer();
    await two.turnOn(one.sync.recoveryKey());
    expect(two.store.session(id)).toBeNull();
    await one.run();
    expect(taken.map((t) => t.id)).toEqual([id, id]);
    await two.run();
    expect(readFileSync(two.fileOf(id), "utf8") === long).toBe(true);
});

it("starts again when the file was written anew", async () => {
    const one = computer();
    const { id } = one.add("Changed", hello);
    await one.turnOn();
    const two = computer();
    await two.turnOn(one.sync.recoveryKey());
    const other = line("user", "Something else", "z");
    writeFileSync(one.fileOf(id), other);
    await one.run();
    await two.run();
    expect(readFileSync(two.fileOf(id), "utf8")).toBe(other);
});

it("keeps a new title when the other computer went on", async () => {
    const one = computer();
    const { id } = one.add("Old title", hello);
    await one.turnOn();
    const two = computer();
    await two.turnOn(one.sync.recoveryKey());
    one.store.updateSession(id, { title: "New title" });
    await one.run();
    appendFileSync(two.fileOf(id), line("user", "more", "b", "a"));
    two.store.updateSession(id, { updatedAt: Date.now() + 5, model: "m" });
    await two.run();
    await one.run();
    for (const { store, fileOf } of [one, two]) {
        expect(store.session(id)).toMatchObject({
            title: "New title",
            model: "m",
        });
        expect(readFileSync(fileOf(id), "utf8")).toContain("more");
    }
});

it("brings everything back before it is turned off", async () => {
    const one = computer();
    const { id, piFile } = one.add("Old", hello);
    age(piFile);
    await one.turnOn();
    one.sync.recoveryKey();
    await one.run();
    expect(existsSync(piFile)).toBe(false);

    await one.sync.turnOff({ deleteCopies: false });
    expect(existsSync(piFile)).toBe(true);
    expect(files.has(id)).toBe(true);
    expect(one.sync.state().status).toBe("off");
    expect(await one.turnOn()).toBe(false);
});

it("can be turned off once another computer deleted the copies", async () => {
    const one = computer();
    one.add("One", hello);
    await one.turnOn();
    const two = computer();
    await two.turnOn(one.sync.recoveryKey());
    await one.sync.turnOff({ deleteCopies: true });
    expect(files.size).toBe(0);
    expect(proof).toBeNull();
    await expect(two.run()).rejects.toThrow("were deleted");
    expect(files.size).toBe(0);
    await two.sync.turnOff({ deleteCopies: false });
    expect(two.sync.state().status).toBe("off");
});

it("uploads nothing for someone else", async () => {
    const { run, be, turnOn, add } = computer();
    await turnOn();
    be("someone else");
    add("Mine", hello);
    await expect(run()).rejects.toThrow("Another account");
    expect(files.size).toBe(0);
});
