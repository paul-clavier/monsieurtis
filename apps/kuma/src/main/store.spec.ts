import type { RunStatus } from "#shared/types";
import { mkdtempSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Store } from "./store";
import { nextRun, Triggers } from "./triggers";

let path: string;
let store: Store;
// Stands in for the keychain: only has to be unreadable and reversible.
const cipher = {
    encrypt: (text: string) =>
        Buffer.from(Buffer.from(text).map((byte) => byte ^ 0xff)),
    decrypt: (data: Uint8Array) =>
        Buffer.from(data.map((byte) => byte ^ 0xff)).toString(),
};
beforeEach(() => {
    path = join(mkdtempSync(join(tmpdir(), "kuma-")), "kuma.db");
    store = new Store(path, cipher);
});

const session = (title: string) =>
    store.addSession({
        kind: "session",
        title,
        folder: null,
        profileId: "default",
        model: null,
        triggerId: null,
    }).id;

describe("Store", () => {
    it("counts tokens by the day", () => {
        const on = (day: number) => new Date(2026, 11, day, 23, 30);
        store.countTokens("groq", { input: 10, output: 1 }, on(1));
        store.countTokens("groq", { input: 20, output: 2 }, on(30));
        store.countTokens("groq", { input: 30, output: 3 }, on(30));
        store.countTokens("claude", { input: 99, output: 9 }, on(30));
        expect(store.tokens("groq", 1, on(30))).toEqual({
            input: 50,
            output: 5,
        });
        expect(store.tokens("groq", 30, on(30))).toEqual({
            input: 60,
            output: 6,
        });
        expect(store.tokens("groq", 30, on(31)).input).toBe(50);
        expect(store.tokens("gemini", 30)).toEqual({ input: 0, output: 0 });
    });

    it("keeps secrets encrypted", () => {
        store.setSecret("openrouter", "sk-visible");
        expect(store.secret("openrouter")).toBe("sk-visible");
        for (const file of [path, `${path}-wal`])
            expect(readFileSync(file).includes("sk-visible")).toBe(false);
        store.setSecret("openrouter", null);
        expect(store.secret("openrouter")).toBeNull();
    });

    it("keeps a webhook's address encrypted, an old one too", () => {
        const id = store.addTrigger({
            kind: "webhook",
            name: "Deploy",
            prompt: "",
            folder: null,
            profileId: "default",
            enabled: true,
            cron: null,
            timeZone: null,
            nextRunAt: null,
            lastRunAt: null,
            secret: "hook-visible",
        });
        store.close();
        const old = new DatabaseSync(path);
        old.exec("UPDATE triggers SET secret = 'hook-older'");
        old.close();
        store = new Store(path, cipher);
        expect(store.triggers()[0]!.secret).toBe("hook-older");
        store.close();
        for (const word of ["hook-visible", "hook-older"])
            expect(readFileSync(path).includes(word)).toBe(false);
        store = new Store(path, cipher);
        store.deleteTrigger(id);
        expect(store.secret(`${id}:hook`)).toBeNull();
    });

    it("never puts a group inside itself", () => {
        const work = store.addGroup("Work", null);
        const clients = store.addGroup("Clients", work);
        store.updateGroup(work, { parentId: clients });
        store.updateGroup(work, { parentId: work });
        expect(store.groups().find((g) => g.id === work)?.parentId).toBeNull();
    });

    it("moves a deleted group's content up one level", () => {
        const work = store.addGroup("Work", null);
        const clients = store.addGroup("Clients", work);
        const inner = store.addGroup("Acme", clients);
        const id = session("Call");
        store.updateSession(id, { groupId: clients });
        store.deleteGroup(clients);
        expect(store.session(id)?.groupId).toBe(work);
        expect(store.groups().find((g) => g.id === inner)?.parentId).toBe(work);
    });

    it("groups artefacts, and keeps them when their group goes", () => {
        const plan = store.addArtefact(session("Trip"), "Plan", "<p>");
        const trips = store.addArtefactGroup("Trips");
        const work = store.addArtefactGroup("Work");
        store.moveArtefact(plan, work);
        store.moveArtefact(plan, trips);
        // One of the server's: it isn't kept here, its place is.
        store.moveArtefact("remote", trips);
        const inside = () => store.artefactGroups().map((g) => g.artefactIds);
        expect(inside()).toEqual([[plan, "remote"], []]);
        store.moveArtefact("remote", null);
        store.deleteArtefactGroup(trips);
        expect(inside()).toEqual([[]]);
        expect(store.artefact(plan)?.title).toBe("Plan");
        store.moveArtefact(plan, work);
        store.deleteArtefact(plan);
        expect(inside()).toEqual([[]]);
    });

    it("finds a session by its title and by what was said", () => {
        const id = session("Holidays");
        session("Other");
        store.addMessage(id, "The ferry leaves at 9");
        const found = (query: string) =>
            store.searchSessions(query).map((hit) => hit.session.id);
        expect(found("holi")).toEqual([id]);
        expect(found("ferry")).toEqual([id]);
        // Not a wildcard.
        expect(found("%")).toEqual([]);
    });

    it("gives a deleted profile's sessions to the default one", () => {
        const profile = store.saveProfile({
            name: "Business",
            prompt: "",
            memory: true,
            includeAll: false,
            connectors: {},
            skills: {},
        });
        const id = session("Work");
        store.updateSession(id, { profileId: profile });
        store.deleteProfile(profile);
        expect(store.session(id)?.profileId).toBe("default");
    });

    it("comes with three profiles, which stay", () => {
        const id = session("Light one");
        store.updateSession(id, { profileId: "light", mentions: ["files"] });
        store.saveProfile({ ...store.profile("light"), name: "Zen" });
        for (const profile of ["default", "light", "auto"])
            store.deleteProfile(profile);
        store.saveProfile({
            ...store.profile("light"),
            id: undefined,
            name: "A",
        });
        expect(store.profiles().map((p) => p.name)).toEqual([
            "Default",
            "Zen",
            "Auto",
            "A",
        ]);
        expect(store.session(id)).toMatchObject({
            profileId: "light",
            mentions: ["files"],
        });
    });
});

describe("Triggers", () => {
    const start = vi.fn(() => "session");
    const running = vi.fn((): RunStatus[] => []);
    let triggers: Triggers;
    beforeEach(() => {
        start.mockClear();
        running.mockReturnValue([]);
        triggers = new Triggers(store, start, running, () => undefined);
    });
    const routine = () =>
        triggers.save({
            kind: "routine",
            name: "Brief",
            prompt: "Good morning",
            folder: null,
            profileId: "default",
            enabled: true,
            cron: "0 9 * * *",
        });

    it("runs a routine once, however many times it was missed", () => {
        const id = routine();
        store.updateTrigger(id, { nextRunAt: Date.now() - 5 * 86_400_000 });
        triggers.tick();
        triggers.tick();
        expect(start).toHaveBeenCalledTimes(1);
        expect(store.triggers()[0]!.nextRunAt).toBeGreaterThan(Date.now());
    });

    it("skips a run while the last one is still going", () => {
        const id = routine();
        store.updateTrigger(id, { nextRunAt: 1 });
        running.mockReturnValue(["waiting"]);
        triggers.tick();
        expect(start).not.toHaveBeenCalled();
    });

    it("runs what the server's clock says once, however often it says it", () => {
        const id = routine();
        store.updateTrigger(id, { nextRunAt: 1 });
        expect(triggers.due(id, "a")).toBe(true);
        expect(triggers.due(id, "a")).toBe(true);
        expect(start).toHaveBeenCalledTimes(1);
        expect(store.triggers()[0]!.nextRunAt).toBeGreaterThan(Date.now());
        triggers.save({ ...store.triggers()[0]!, id, enabled: false });
        expect(triggers.due(id, "b")).toBe(false);
        expect(triggers.due("other", "c")).toBe(false);
        expect(start).toHaveBeenCalledTimes(1);
    });

    it("doesn't run what is off, and refuses a wrong schedule", () => {
        const id = routine();
        triggers.save({ ...store.triggers()[0]!, id, enabled: false });
        triggers.tick(Date.now() + 7 * 86_400_000);
        expect(start).not.toHaveBeenCalled();
        expect(() => nextRun("every day")).toThrow("Invalid schedule");
        // With seconds.
        expect(() => nextRun("* * * * * *")).toThrow("Invalid schedule");
    });

    it("runs on the user's time, wherever the server is", () => {
        const next = nextRun(
            "0 9 * * *",
            new Date("2026-12-24T00:00:00Z"),
            "Europe/Paris",
        );
        expect(new Date(next).toISOString()).toBe("2026-12-24T08:00:00.000Z");
    });

    it("takes a name once, whatever its case, for each kind", () => {
        const id = routine();
        expect(routine).toThrow('Another routine is named "Brief"');
        const { name, ...saved } = store.triggers()[0]!;
        expect(() =>
            triggers.save({ ...saved, id: undefined, name: " bRIEF " }),
        ).toThrow("Another routine");
        // Itself isn't another one.
        triggers.save({ ...saved, id, name: "brief" });
        expect(store.triggers()[0]!.name).toBe("brief");
    });

    describe("webhooks", () => {
        const webhook = (on: Triggers) =>
            on.save({
                kind: "webhook",
                name: "Deploys",
                prompt: "Read this",
                folder: null,
                profileId: "default",
                enabled: true,
                cron: null,
            });

        it("only exist on the server", () => {
            expect(() => webhook(triggers)).toThrow("run remotely");
        });

        it("start one session for a call that comes twice, none when off", async () => {
            const onServer = new Triggers(
                store,
                start,
                running,
                () => undefined,
                "http://server.test",
            );
            const id = webhook(onServer);
            const server = createServer((request, response) =>
                onServer.answer(request, response),
            );
            await new Promise<void>((done) => server.listen(0, done));
            const { port } = server.address() as AddressInfo;
            const [{ url } = { url: null }] = onServer.list();
            const call = async (delivery: string) =>
                (
                    await fetch(
                        url!.replace(
                            "http://server.test",
                            `http://127.0.0.1:${port}`,
                        ),
                        {
                            method: "POST",
                            headers: { "X-Kuma-Delivery": delivery },
                            body: "hello",
                        },
                    )
                ).status;
            try {
                expect(await call("a")).toBe(202);
                expect(await call("a")).toBe(202);
                expect(start).toHaveBeenCalledTimes(1);
                expect(start).toHaveBeenCalledWith(
                    expect.objectContaining({ id }),
                    expect.stringContaining("hello"),
                );
                expect(await call("b")).toBe(202);
                expect(start).toHaveBeenCalledTimes(2);
                running.mockReturnValue(
                    Array(5).fill("running") as RunStatus[],
                );
                // It waits for its turn.
                expect(await call("busy")).toBe(202);
                expect(start).toHaveBeenCalledTimes(2);
                expect(await call("b")).toBe(202);
                expect(start).toHaveBeenCalledTimes(2);
                onServer.save({
                    ...store.triggers()[0]!,
                    enabled: false,
                });
                expect(await call("c")).toBe(404);
                expect(start).toHaveBeenCalledTimes(2);
            } finally {
                server.close();
            }
        });
    });
});
