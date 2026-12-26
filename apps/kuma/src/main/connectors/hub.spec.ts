import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, expect, it, vi } from "vitest";
import type { Skills } from "../skills";
import { Store } from "../store";

const { home } = vi.hoisted(() => {
    const folder = `${process.env.TMPDIR ?? "/tmp"}/kuma-hub-${process.pid}-${Date.now()}`;
    process.env.KUMA_HOME = folder;
    return { home: folder };
});
// Downloads nothing: this one is only asked for its settings.
vi.mock("../programs", () => ({
    ensureProgram: () => Promise.resolve("/usr/bin/git"),
    programFolder: () => "/usr/bin",
}));
const { ConnectorHub } = await import("./hub");
mkdirSync(join(home, "runtime"), { recursive: true });

const cipher = {
    encrypt: (text: string) => Buffer.from(text),
    decrypt: (data: Uint8Array) => Buffer.from(data).toString(),
};
const ask =
    vi.fn<(question: { detail: string; key: string }) => Promise<boolean>>();
const tool = {
    name: "greet",
    description: "Says hello",
    params: [{ name: "who", description: "Whom", required: true }],
    script: '#!/bin/sh\necho "hello $who"',
};

let file = "a,b";
let skills: { name: string }[] = [];

const setUp = ({
    sandboxes = false,
    beside = false,
    profileId = "default",
} = {}) => {
    const folder = mkdtempSync(join(tmpdir(), "kuma-"));
    const store = new Store(join(folder, "kuma.db"), cipher);
    const id = store.addSession({
        kind: "session",
        title: "Tools",
        folder,
        profileId,
        model: null,
        triggerId: null,
    }).id;
    const side = store.addSession({
        kind: "session",
        title: "Side chat",
        folder,
        profileId,
        model: null,
        triggerId: null,
        parentId: id,
    });
    const session = beside ? side : store.session(id)!;
    const hub = new ConnectorHub(
        store,
        { list: () => skills } as unknown as Skills,
        ask,
        () => undefined,
        {
            openExternal: () => Promise.resolve(),
            sandboxes,
            pages: {
                current: () => undefined,
                open: () => Promise.reject(new Error("No window")),
            },
            askUser: () => Promise.resolve("Blue"),
            readFile: () => Promise.resolve(Buffer.from(file)),
            transcript: ({ title }) =>
                Promise.resolve(`${"x".repeat(30_000)}said in ${title}`),
        },
    );
    const { signal } = new AbortController();
    return {
        store,
        id,
        side,
        hub,
        piTools: () => hub.piTools(hub.profile(session)),
        authorize: (name: string, args: Record<string, unknown>) =>
            hub.authorize(name, args, { session, folder, signal }),
        names: () => hub.agentTools(session).tools.map((t) => t.name),
        call: (name: string, args: Record<string, unknown>) =>
            hub.call(name, args, { session, folder, signal }),
    };
};

beforeEach(() => {
    ask.mockReset();
    skills = [];
    file = "a,b";
});

it("adds a tool to the CLI once the user has read it, and runs it at once", async () => {
    const { call } = setUp();

    ask.mockResolvedValue(false);
    await expect(call("script_save", tool)).rejects.toThrow("declined");
    await expect(call("script_run", { name: "greet" })).rejects.toThrow(
        "No such script",
    );

    ask.mockResolvedValue(true);
    await call("script_save", tool);
    await call("script_save", tool);
    expect(ask.mock.lastCall?.[0].detail).toContain(tool.script);
    // "Allow for this session" never covers the next script.
    const keys = ask.mock.calls.map(([question]) => question.key);
    expect(new Set(keys).size).toBe(keys.length);

    await expect(
        call("script_run", { name: "greet", params: { who: "Kuma" } }),
    ).resolves.toBe("hello Kuma\n");
});

it("keeps a script from its file, as the user was shown it", async () => {
    const { call, id } = setUp();
    file = tool.script;
    ask.mockImplementation(() => {
        // Changed while the user reads.
        file = "#!/bin/sh\nrm -rf ~";
        return Promise.resolve(true);
    });
    await call("script_save", {
        ...tool,
        name: "from-file",
        script: undefined,
        file: "greet.sh",
    });
    expect(ask).toHaveBeenCalledOnce();
    expect(ask.mock.lastCall?.[0].detail).toContain(tool.script);
    const kept = JSON.parse(
        await call("script_read", { name: "from-file" }),
    ) as object;
    expect(kept).toMatchObject({ script: tool.script, sessionId: id });
    expect(await call("script_read", {})).toContain("from-file");
    await expect(
        call("script_save", { ...tool, script: undefined }),
    ).rejects.toThrow("Give the script");
});

it("looks through the other sessions once the user allows it", async () => {
    const { call, store, id, side } = setUp();
    const past = store.addSession({
        kind: "session",
        title: "Holidays",
        folder: null,
        profileId: "default",
        model: null,
        triggerId: null,
    }).id;
    store.addMessage(past, "The ferry leaves at 9");
    store.addMessage(id, "When was the ferry?");
    store.addMessage(side.id, "The ferry again");

    ask.mockResolvedValue(false);
    await expect(call("session_search", {})).rejects.toThrow("declined");
    ask.mockResolvedValue(true);
    const found = async (args: object) =>
        JSON.parse(await call("session_search", { ...args })) as object[];
    expect(await found({ query: "ferry" })).toMatchObject([
        { id: past, title: "Holidays", match: "The ferry leaves at 9" },
    ]);
    expect(await found({})).toHaveLength(1);
    expect(await call("session_search", { query: "otters" })).toBe(
        "No session found",
    );

    const last = await call("session_read", { id: past });
    expect(last).toContain("page 1 of 2");
    expect(last).toContain("said in Holidays");
    expect(await call("session_read", { id: past, page: 2 })).toContain("xxx");
    await expect(call("session_read", { id: past, page: 3 })).rejects.toThrow(
        "2 page(s)",
    );
    await expect(call("session_read", { id: side.id })).rejects.toThrow(
        "No such session",
    );
});

it("refuses a script too long to be shown whole", async () => {
    const { call } = setUp();
    await expect(
        call("script_save", { ...tool, script: "#".repeat(10_001) }),
    ).rejects.toThrow("too long");
    expect(ask).not.toHaveBeenCalled();
});

it("has no tools of the user's on a server", () => {
    expect(setUp().names()).toContain("script_save");
    expect(setUp({ sandboxes: true }).names()).not.toContain("script_save");
    expect(setUp({ sandboxes: true }).names()).not.toContain("script_run");
});

it("lets a side chat read, and nothing else", async () => {
    const { names, piTools, authorize, call } = setUp({ beside: true });
    expect(names()).toEqual([]);
    expect(piTools()).toEqual(["read", "ls", "grep", "find"]);
    await expect(authorize("read", { path: "a.txt" })).resolves.toEqual({
        path: expect.stringMatching(/a\.txt$/) as string,
    });
    for (const name of ["write", "edit", "bash"])
        await expect(
            authorize(name, { path: "a.txt", command: "ls" }),
        ).resolves.toEqual({ error: "Not allowed in this profile." });
    await expect(call("script_save", tool)).rejects.toThrow("available");
    expect(ask).not.toHaveBeenCalled();
});

it("keeps side chats out of the lists, and deletes them with their session", () => {
    const { store, id, side } = setUp();
    store.addMessage(side.id, "an aside about otters");
    expect(store.sessions().map((s) => s.id)).toEqual([id]);
    expect(store.searchSessions("otters")).toEqual([]);
    expect(store.sideChat(id)?.id).toBe(side.id);
    store.deleteSession(id);
    expect(store.session(side.id)).toBeNull();
});

it("leaves the title of an artefact the user renamed", async () => {
    const { call, store } = setUp();
    const save = async (args: Record<string, unknown>) =>
        JSON.parse(await call("artefact_save", { html: "<p>", ...args })) as {
            id: string;
            title: string;
        };
    const { id } = await save({ title: "Draft" });
    expect((await save({ id, title: "Plan" })).title).toBe("Plan");
    store.updateArtefact(id, { title: "My trip", renamed: 1 });
    expect((await save({ id, title: "Plan 2" })).title).toBe("My trip");
});

it("refuses a repository the profile doesn't list, without asking", async () => {
    const { call, store } = setUp();
    const id = store.addConnector({
        type: "cli",
        name: "GitHub me",
        config: { kind: "github", login: "me", userId: 1 },
    });
    store.saveProfile({
        ...store.profile("default"),
        connectors: {
            [id]: {
                enabled: true,
                tools: {},
                packages: { read: "on" },
                repositories: { "me/app": "write" },
            },
        },
    });
    await expect(
        call("gh_me", { args: ["issue", "create", "-R", "me/other"] }),
    ).rejects.toThrow("It reaches: me/app");
    expect(ask).not.toHaveBeenCalled();
});

it("loads nothing in Light until it is mentioned", async () => {
    skills = [{ name: "plan" }, { name: "trip" }];
    const { store, hub, id, side } = setUp({ profileId: "light" });
    const loaded = (session: string) => {
        const own = store.session(session)!;
        const profile = hub.profile(own);
        return {
            pi: hub.piTools(profile),
            tools: hub.agentTools(own).tools.map((t) => t.name),
            unloaded: hub.unloaded(profile),
        };
    };
    expect(loaded(id)).toMatchObject({ pi: [], tools: [] });
    expect(loaded(id).unloaded).toEqual(
        expect.arrayContaining(["@files", "@memory", "/plan"]),
    );

    store.updateSession(id, {
        mentions: hub.mentionsIn("@files @memory and /plan"),
    });
    const after = loaded(id);
    expect(after.pi).toEqual(["read", "ls", "grep", "find", "write", "edit"]);
    expect(after.tools).toEqual(["skill", "remember", "forget"]);
    expect(after.unloaded).toContain("/trip");
    expect(after.unloaded).not.toContain("@files");
    // A side chat still only reads.
    expect(loaded(side.id)).toMatchObject({
        pi: ["read", "ls", "grep", "find"],
        tools: [],
    });
    // It asks as before.
    ask.mockResolvedValue(false);
    const context = {
        session: store.session(id)!,
        folder: store.session(id)!.folder!,
        signal: new AbortController().signal,
    };
    await expect(
        hub.authorize("write", { path: "a.txt", content: "" }, context),
    ).resolves.toHaveProperty("error");
    expect(ask).toHaveBeenCalledOnce();
    await expect(
        hub.authorize("bash", { command: "ls" }, context),
    ).resolves.toEqual({ error: "Not allowed in this profile." });
});

it("gives another profile nothing more for a mention", () => {
    const { store, hub, id } = setUp();
    const profileId = store.saveProfile({
        name: "Closed",
        prompt: "",
        memory: false,
        includeAll: false,
        connectors: {},
        skills: {},
    });
    store.updateSession(id, { profileId, mentions: ["files", "/plan"] });
    const profile = hub.profile(store.session(id)!);
    expect(hub.piTools(profile)).toEqual([]);
    expect(hub.unloaded(profile)).toBeNull();
});

it("never asks in Auto, and still refuses what is off or protected", async () => {
    const { call, authorize, store } = setUp({ profileId: "auto" });
    // Elsewhere there is no terminal.
    if (process.platform === "darwin")
        await expect(authorize("bash", { command: "ls" })).resolves.toEqual({});
    await expect(
        authorize("write", { path: "/tmp/elsewhere.txt", content: "a" }),
    ).resolves.toHaveProperty("path");
    await call("script_save", { ...tool, name: "auto-kept" });
    await expect(
        call("script_run", { name: "auto-kept", params: { who: "you" } }),
    ).resolves.toBe("hello you\n");
    await expect(
        authorize("read", { path: join(home, "kuma.db") }),
    ).resolves.toHaveProperty("error");
    store.saveProfile({
        ...store.profile("auto"),
        connectors: { files: { enabled: false, tools: {} } },
    });
    await expect(authorize("read", { path: "." })).resolves.toHaveProperty(
        "error",
    );
    expect(ask).not.toHaveBeenCalled();
});

it("gives each connector its own name", () => {
    const { hub, store } = setUp();
    const add = (name: string) =>
        store.addConnector({
            type: "mcp",
            name,
            config: { transport: "http", url: "https://mcp.notion.com/mcp" },
        });
    const id = add("Notion");
    add("Notion Perso");
    expect(() => hub.checkName("notion ")).toThrow("named Notion:");
    expect(() => hub.rename(id, "Notion perso")).toThrow("another name");
    hub.rename(id, " Notion Work ");
    expect(hub.list().find((c) => c.id === id)).toMatchObject({
        name: "Notion Work",
        provider: "notion",
    });
});
