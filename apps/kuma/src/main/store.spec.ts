import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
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
    it("keeps secrets encrypted", () => {
        store.setSecret("groq", "gsk_visible");
        expect(store.secret("groq")).toBe("gsk_visible");
        for (const file of [path, `${path}-wal`])
            expect(readFileSync(file).includes("gsk_visible")).toBe(false);
        store.setSecret("groq", null);
        expect(store.secret("groq")).toBeNull();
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
});

describe("Triggers", () => {
    const start = vi.fn(() => "session");
    const running = vi.fn(() => false);
    let triggers: Triggers;
    beforeEach(() => {
        start.mockClear();
        running.mockReturnValue(false);
        triggers = new Triggers(store, 0, start, running, () => undefined);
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
        running.mockReturnValue(true);
        triggers.tick();
        expect(start).not.toHaveBeenCalled();
    });

    it("doesn't run what is off, and refuses a wrong schedule", () => {
        const id = routine();
        triggers.save({ ...store.triggers()[0]!, id, enabled: false });
        triggers.tick(Date.now() + 7 * 86_400_000);
        expect(start).not.toHaveBeenCalled();
        expect(() => nextRun("every day")).toThrow("Invalid schedule");
    });
});
