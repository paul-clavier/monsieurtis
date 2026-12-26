import {
    AUTO_PROFILE,
    DEFAULT_PROFILE,
    isBuiltIn,
    LIGHT_PROFILE,
} from "#shared/mentions";
import type { Provider } from "#shared/models";
import type {
    ArtefactGroup,
    ArtefactKind,
    Group,
    Memory,
    Profile,
    Session,
    SessionKind,
    Trigger,
    Version,
} from "#shared/types";
import type { TokenCount } from "#shared/usage";
import { randomUUID } from "node:crypto";
import type { SQLInputValue } from "node:sqlite";
import { DatabaseSync } from "node:sqlite";

export type StoredSession = Omit<Session, "status"> & {
    /** Pi's file for this conversation, once it has one. */
    piFile: string | null;
    /** The session this one is the side chat of. */
    parentId: string | null;
    /** A `Parked`, as JSON. */
    parked: string | null;
    /** What the user loaded by its name: see `mentionsIn`. */
    mentions: string[];
};
export type StoredTrigger = Omit<Trigger, "url"> & { secret: string | null };
export interface StoredConnector {
    id: string;
    type: "mcp" | "cli";
    name: string;
    config: unknown;
}
export interface StoredArtefact {
    id: string;
    title: string;
    sessionId: string | null;
    /** The content, whatever the kind. */
    html: string;
    kind: ArtefactKind;
    state: string | null;
    /** By the user: agents then leave its title alone. 1 or 0. */
    renamed: number;
    createdAt: number;
    updatedAt: number;
}

type VersionKind = "profile" | "skill";
const MAX_VERSIONS = 50;

type Row = Record<string, any>;

/** One entry per schema version: never edit one that shipped, add the next. */
const MIGRATIONS = [
    `
    CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE secrets (key TEXT PRIMARY KEY, value BLOB NOT NULL);
    CREATE TABLE groups (
        id TEXT PRIMARY KEY, name TEXT NOT NULL,
        parentId TEXT REFERENCES groups(id) ON DELETE SET NULL,
        collapsed INTEGER NOT NULL DEFAULT 0, position INTEGER NOT NULL
    );
    CREATE TABLE profiles (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, prompt TEXT NOT NULL,
        memory INTEGER NOT NULL, includeAll INTEGER NOT NULL,
        connectors TEXT NOT NULL, skills TEXT NOT NULL,
        isDefault INTEGER NOT NULL
    );
    CREATE TABLE triggers (
        id TEXT PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL,
        prompt TEXT NOT NULL, folder TEXT, profileId TEXT NOT NULL,
        enabled INTEGER NOT NULL, cron TEXT, nextRunAt INTEGER,
        lastRunAt INTEGER, secret TEXT
    );
    CREATE TABLE sessions (
        id TEXT PRIMARY KEY, kind TEXT NOT NULL, title TEXT NOT NULL,
        folder TEXT, profileId TEXT NOT NULL,
        groupId TEXT REFERENCES groups(id) ON DELETE SET NULL,
        favorite INTEGER NOT NULL DEFAULT 0, unread INTEGER NOT NULL DEFAULT 0,
        triggerId TEXT REFERENCES triggers(id) ON DELETE SET NULL,
        model TEXT, piFile TEXT,
        createdAt INTEGER NOT NULL, updatedAt INTEGER NOT NULL
    );
    CREATE TABLE messages (
        sessionId TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
        text TEXT NOT NULL
    );
    CREATE INDEX messages_session ON messages(sessionId);
    CREATE TABLE memories (
        id TEXT PRIMARY KEY,
        profileId TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        content TEXT NOT NULL, createdAt INTEGER NOT NULL
    );
    CREATE TABLE connectors (
        id TEXT PRIMARY KEY, type TEXT NOT NULL, name TEXT NOT NULL,
        config TEXT NOT NULL
    );
    CREATE TABLE artefacts (
        id TEXT PRIMARY KEY, title TEXT NOT NULL,
        sessionId TEXT REFERENCES sessions(id) ON DELETE SET NULL,
        html TEXT NOT NULL, state TEXT,
        createdAt INTEGER NOT NULL, updatedAt INTEGER NOT NULL
    );
    `,
    // Groq is gone: its key, and the models that ran on it.
    `
    DELETE FROM secrets WHERE key = 'groq';
    DELETE FROM settings WHERE key = 'model' AND value NOT LIKE 'claude-%';
    UPDATE sessions SET model = NULL WHERE model NOT LIKE 'claude-%';
    `,
    // So is the Claude API.
    `
    DELETE FROM secrets WHERE key = 'claude';
    DELETE FROM settings WHERE key = 'model' AND value LIKE 'claude-%';
    UPDATE sessions SET model = NULL WHERE model LIKE 'claude-%';
    `,
    // Side chats.
    `
    ALTER TABLE sessions ADD COLUMN parentId TEXT
        REFERENCES sessions(id) ON DELETE CASCADE;
    `,
    // Groups of artefacts. Those of the server are in no table here.
    `
    CREATE TABLE artefactGroups (
        id TEXT PRIMARY KEY, name TEXT NOT NULL,
        collapsed INTEGER NOT NULL DEFAULT 0, position INTEGER NOT NULL
    );
    CREATE TABLE artefactPlaces (
        artefactId TEXT PRIMARY KEY,
        groupId TEXT NOT NULL REFERENCES artefactGroups(id) ON DELETE CASCADE
    );
    ALTER TABLE artefacts ADD COLUMN renamed INTEGER NOT NULL DEFAULT 0;
    `,
    // Of a session whose process was stopped while it waited for the user.
    `ALTER TABLE sessions ADD COLUMN parked TEXT;`,
    // The server isn't on the user's time.
    `ALTER TABLE triggers ADD COLUMN timeZone TEXT;`,
    // Not only pages; and what profiles and skills were before a change.
    `
    ALTER TABLE artefacts ADD COLUMN kind TEXT NOT NULL DEFAULT 'html';
    CREATE TABLE versions (
        id TEXT PRIMARY KEY, kind TEXT NOT NULL, itemId TEXT NOT NULL,
        content TEXT NOT NULL, createdAt INTEGER NOT NULL
    );
    CREATE INDEX versions_item ON versions(kind, itemId);
    `,
    // The Light profile.
    `ALTER TABLE sessions ADD COLUMN mentions TEXT NOT NULL DEFAULT '[]';`,
    // What is online of each session. It outlives the session: its deletion has
    // to be told.
    `
    CREATE TABLE copies (
        id TEXT PRIMARY KEY, offset INTEGER NOT NULL,
        length INTEGER NOT NULL, hash TEXT NOT NULL,
        detailsTag TEXT, details TEXT NOT NULL,
        deleted INTEGER NOT NULL DEFAULT 0
    );
    `,
    // What the models used, by day.
    `
    CREATE TABLE tokens (
        day TEXT NOT NULL, provider TEXT NOT NULL,
        input INTEGER NOT NULL, output INTEGER NOT NULL,
        PRIMARY KEY (day, provider)
    );
    `,
];

/** What is known of a session's copy online. */
export interface StoredCopy {
    /** Where the next part goes, there. */
    offset: number;
    /** How much of the conversation's file is there, and what that is. */
    length: number;
    hash: string;
    /** The server's name for the details that are there. */
    detailsTag: string | null;
    /** Those, as JSON. Empty: not known. */
    details: string;
    /** The session is gone, and its copy still there. */
    deleted: boolean;
}

/** The user's day, not UTC's. */
const dayOf = (date: Date) =>
    [date.getFullYear(), date.getMonth() + 1, date.getDate()]
        .map((part) => String(part).padStart(2, "0"))
        .join("-");

/** The part of a text around what was searched for. */
export const snippetOf = (text: string | null, query: string) => {
    const at = text?.toLowerCase().indexOf(query.toLowerCase()) ?? -1;
    return text && at >= 0
        ? text.slice(Math.max(0, at - 40), at + 80).replace(/\s+/g, " ")
        : null;
};

/** Encrypts secrets with the system keychain (Electron's safeStorage). */
export interface Cipher {
    encrypt: (text: string) => Buffer;
    decrypt: (data: Buffer) => string;
}

export class Store {
    private readonly db: DatabaseSync;

    constructor(
        path: string,
        private readonly cipher: Cipher,
    ) {
        this.db = new DatabaseSync(path);
        this.db.exec(
            "PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA secure_delete = ON;",
        );
        const version = Number(this.get("PRAGMA user_version")!.user_version);
        for (let v = version; v < MIGRATIONS.length; v++)
            this.transaction(() => {
                this.db.exec(MIGRATIONS[v]!);
                this.db.exec(`PRAGMA user_version = ${v + 1}`);
            });
        this.hideWebhooks();
        if (!this.get("SELECT 1 FROM profiles WHERE isDefault = 1"))
            this.insert("profiles", {
                id: DEFAULT_PROFILE,
                name: "Default",
                prompt: "",
                memory: 1,
                includeAll: 1,
                connectors: "{}",
                skills: "{}",
                isDefault: 1,
            });
        if (!this.get("SELECT 1 FROM profiles WHERE id = ?", LIGHT_PROFILE))
            this.insert("profiles", {
                id: LIGHT_PROFILE,
                name: "Light",
                prompt: "",
                memory: 0,
                includeAll: 0,
                connectors: "{}",
                skills: "{}",
                isDefault: 0,
            });
        if (!this.get("SELECT 1 FROM profiles WHERE id = ?", AUTO_PROFILE))
            this.insert("profiles", {
                id: AUTO_PROFILE,
                name: "Auto",
                prompt: "",
                memory: 1,
                includeAll: 1,
                connectors: "{}",
                skills: "{}",
                isDefault: 0,
            });
    }

    close() {
        this.db.close();
    }

    // ---- settings and secrets ----------------------------------------------

    setting(key: string): string | null {
        return (
            (this.get("SELECT value FROM settings WHERE key = ?", key)
                ?.value as string | undefined) ?? null
        );
    }

    setSetting(key: string, value: string | null) {
        if (value === null) this.run("DELETE FROM settings WHERE key = ?", key);
        else
            this.run(
                "INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)",
                key,
                value,
            );
    }

    secret(key: string): string | null {
        const row = this.get("SELECT value FROM secrets WHERE key = ?", key);
        if (!row) return null;
        try {
            return this.cipher.decrypt(Buffer.from(row.value as Uint8Array));
        } catch {
            // The keychain entry is gone: the secret has to be entered again.
            return null;
        }
    }

    setSecret(key: string, value: string | null) {
        if (value === null) this.run("DELETE FROM secrets WHERE key = ?", key);
        else
            this.run(
                "INSERT OR REPLACE INTO secrets (key, value) VALUES (?, ?)",
                key,
                this.cipher.encrypt(value),
            );
    }

    /** Encrypts again those that aren't as they would be now. */
    renewSecrets(isCurrent: (data: Buffer) => boolean) {
        for (const { key, value } of this.all(
            "SELECT key, value FROM secrets",
        )) {
            if (isCurrent(Buffer.from(value as Uint8Array))) continue;
            const secret = this.secret(key as string);
            if (secret !== null) this.setSecret(key as string, secret);
        }
    }

    // ---- sessions ----------------------------------------------------------

    /** Without the side chats, which show in their session. */
    sessions(): StoredSession[] {
        return this.all(
            "SELECT * FROM sessions WHERE parentId IS NULL ORDER BY updatedAt DESC",
        ).map(toSession);
    }

    sideChat(parentId: string): StoredSession | null {
        const row = this.get(
            "SELECT * FROM sessions WHERE parentId = ?",
            parentId,
        );
        return row ? toSession(row) : null;
    }

    session(id: string): StoredSession | null {
        const row = this.get("SELECT * FROM sessions WHERE id = ?", id);
        return row ? toSession(row) : null;
    }

    addSession(input: {
        kind: SessionKind;
        title: string;
        folder: string | null;
        profileId: string;
        model: string | null;
        triggerId: string | null;
        parentId?: string;
    }): StoredSession {
        const id = randomUUID();
        const now = Date.now();
        this.insert("sessions", {
            ...input,
            parentId: input.parentId ?? null,
            id,
            createdAt: now,
            updatedAt: now,
        });
        return this.session(id)!;
    }

    updateSession(id: string, { mentions, ...change }: Partial<StoredSession>) {
        this.update("sessions", id, {
            ...change,
            ...(mentions ? { mentions: JSON.stringify(mentions) } : {}),
        });
    }

    deleteSession(id: string) {
        this.transaction(() => {
            this.run("DELETE FROM sessions WHERE id = ?", id);
            this.run("UPDATE copies SET deleted = 1 WHERE id = ?", id);
        });
    }

    /** One of another computer, as it is there. */
    takeSession(
        input: Pick<
            StoredSession,
            | "id"
            | "kind"
            | "title"
            | "folder"
            | "profileId"
            | "favorite"
            | "model"
            | "mentions"
            | "piFile"
            | "createdAt"
            | "updatedAt"
        >,
    ) {
        this.insert("sessions", {
            ...input,
            mentions: JSON.stringify(input.mentions),
        });
    }

    copies(): (StoredCopy & { id: string })[] {
        return this.all("SELECT * FROM copies").map(
            (row) =>
                ({ ...row, deleted: row.deleted === 1 }) as StoredCopy & {
                    id: string;
                },
        );
    }

    copy(sessionId: string): StoredCopy | null {
        const row = this.get("SELECT * FROM copies WHERE id = ?", sessionId);
        return row
            ? ({ ...row, deleted: row.deleted === 1 } as StoredCopy)
            : null;
    }

    saveCopy(sessionId: string, copy: Omit<StoredCopy, "deleted">) {
        const { offset, length, hash, detailsTag, details } = copy;
        this.put("copies", {
            id: sessionId,
            offset,
            length,
            hash,
            detailsTag,
            details,
            // Maybe while it was on its way.
            deleted: this.session(sessionId) === null,
        });
    }

    forgetCopy(sessionId: string) {
        this.run("DELETE FROM copies WHERE id = ?", sessionId);
    }

    clearCopies() {
        this.run("DELETE FROM copies");
    }

    // ---- tokens --------------------------------------------------------------

    countTokens(
        provider: Provider,
        { input, output }: TokenCount,
        now = new Date(),
    ) {
        this.run(
            `INSERT INTO tokens (day, provider, input, output) VALUES (?, ?, ?, ?)
            ON CONFLICT (day, provider) DO UPDATE SET
                input = input + excluded.input, output = output + excluded.output`,
            dayOf(now),
            provider,
            input,
            output,
        );
    }

    /** Used in the last `days`, today included. */
    tokens(provider: Provider, days: number, now = new Date()): TokenCount {
        const from = new Date(now);
        from.setDate(from.getDate() - days + 1);
        const { input, output } = this.get(
            `SELECT COALESCE(SUM(input), 0) AS input, COALESCE(SUM(output), 0) AS output
            FROM tokens WHERE provider = ? AND day >= ?`,
            provider,
            dayOf(from),
        )!;
        return { input: Number(input), output: Number(output) };
    }

    addMessage(sessionId: string, text: string) {
        this.insert("messages", { sessionId, text });
    }

    /** In the place of those there were. */
    setMessages(sessionId: string, texts: string[]) {
        this.transaction(() => {
            this.run("DELETE FROM messages WHERE sessionId = ?", sessionId);
            for (const text of texts) this.addMessage(sessionId, text);
        });
    }

    /** Sessions whose title or messages contain the text, with a match. */
    searchSessions(
        query: string,
    ): { session: StoredSession; text: string | null }[] {
        const like = `%${query.replace(/[\\%_]/g, "\\$&")}%`;
        return this.all(
            `SELECT s.*, (
                SELECT m.text FROM messages m
                WHERE m.sessionId = s.id AND m.text LIKE ? ESCAPE '\\' LIMIT 1
            ) AS matched
            FROM sessions s
            WHERE s.parentId IS NULL
                AND (s.title LIKE ? ESCAPE '\\' OR matched IS NOT NULL)
            ORDER BY s.updatedAt DESC LIMIT 30`,
            like,
            like,
        ).map((row) => ({
            session: toSession(row),
            text: (row.matched as string | null) ?? null,
        }));
    }

    // ---- groups ------------------------------------------------------------

    groups(): Group[] {
        return this.all("SELECT * FROM groups ORDER BY position").map(
            (row) => ({ ...row, collapsed: row.collapsed === 1 }) as Group,
        );
    }

    addGroup(name: string, parentId: string | null): string {
        const id = randomUUID();
        const { next } = this.get(
            "SELECT COALESCE(MAX(position), 0) + 1 AS next FROM groups",
        )!;
        this.insert("groups", { id, name, parentId, position: next });
        return id;
    }

    updateGroup(id: string, change: Partial<Group>) {
        if (change.parentId) {
            // A group can't end up inside itself.
            const parents = new Map(
                this.groups().map((g) => [g.id, g.parentId]),
            );
            let cursor: string | null = change.parentId;
            while (cursor) {
                if (cursor === id) return;
                cursor = parents.get(cursor) ?? null;
            }
        }
        this.update("groups", id, change);
    }

    /** What was inside moves up one level. */
    deleteGroup(id: string) {
        const group = this.get("SELECT parentId FROM groups WHERE id = ?", id);
        if (!group) return;
        const parentId = group.parentId as string | null;
        this.transaction(() => {
            this.run(
                "UPDATE groups SET parentId = ? WHERE parentId = ?",
                parentId,
                id,
            );
            this.run(
                "UPDATE sessions SET groupId = ? WHERE groupId = ?",
                parentId,
                id,
            );
            this.run("DELETE FROM groups WHERE id = ?", id);
        });
    }

    // ---- versions ------------------------------------------------------------

    /** Keeps what something was, before it is changed. */
    addVersion(kind: VersionKind, itemId: string, content: object) {
        this.insert("versions", {
            id: randomUUID(),
            kind,
            itemId,
            content: JSON.stringify(content),
            createdAt: Date.now(),
        });
        this.run(
            `DELETE FROM versions WHERE kind = ? AND itemId = ? AND id NOT IN (
                SELECT id FROM versions WHERE kind = ? AND itemId = ?
                ORDER BY createdAt DESC, rowid DESC LIMIT ${MAX_VERSIONS}
            )`,
            kind,
            itemId,
            kind,
            itemId,
        );
    }

    versions<T>(kind: VersionKind, itemId: string): Version<T>[] {
        return this.all(
            "SELECT id, content, createdAt FROM versions WHERE kind = ? AND itemId = ? ORDER BY createdAt DESC, rowid DESC",
            kind,
            itemId,
        ).map((row) => ({
            id: row.id as string,
            createdAt: row.createdAt as number,
            content: JSON.parse(row.content as string) as T,
        }));
    }

    /** `to` is null when it is deleted. */
    moveVersions(kind: VersionKind, itemId: string, to: string | null) {
        if (to === null)
            this.run(
                "DELETE FROM versions WHERE kind = ? AND itemId = ?",
                kind,
                itemId,
            );
        else
            this.run(
                "UPDATE versions SET itemId = ? WHERE kind = ? AND itemId = ?",
                to,
                kind,
                itemId,
            );
    }

    // ---- profiles and memory -----------------------------------------------

    profiles(): Profile[] {
        return this.all(
            "SELECT * FROM profiles ORDER BY isDefault DESC, id = ? DESC, id = ? DESC, name COLLATE NOCASE",
            LIGHT_PROFILE,
            AUTO_PROFILE,
        ).map(toProfile);
    }

    /** The profile, or the default one when it was deleted. */
    profile(id: string): Profile {
        return toProfile(
            this.get(
                "SELECT * FROM profiles WHERE id = ? OR isDefault = 1 ORDER BY isDefault",
                id,
            )!,
        );
    }

    saveProfile(input: Omit<Profile, "id" | "isDefault"> & { id?: string }) {
        const id = input.id ?? randomUUID();
        const row = {
            name: input.name,
            prompt: input.prompt,
            memory: input.memory,
            includeAll: input.includeAll,
            connectors: JSON.stringify(input.connectors),
            skills: JSON.stringify(input.skills),
        };
        if (input.id) this.update("profiles", id, row);
        else this.insert("profiles", { id, ...row, isDefault: 0 });
        return id;
    }

    deleteProfile(id: string) {
        if (isBuiltIn(id)) return;
        this.transaction(() => {
            for (const table of ["sessions", "triggers"])
                this.run(
                    `UPDATE ${table} SET profileId = 'default' WHERE profileId = ?`,
                    id,
                );
            this.run("DELETE FROM profiles WHERE id = ? AND isDefault = 0", id);
        });
    }

    /** Takes over the profiles and groups of another Kuma, as they are. */
    mirror({ profiles, groups }: { profiles: Profile[]; groups: Group[] }) {
        const gone = profiles.length
            ? this.profiles().filter(
                  (p) => !profiles.some((q) => q.id === p.id),
              )
            : [];
        for (const { id } of gone) this.deleteProfile(id);
        this.transaction(() => {
            // A group may come before the one it is in.
            this.db.exec("PRAGMA defer_foreign_keys = ON");
            for (const { id } of this.groups())
                if (!groups.some((g) => g.id === id))
                    this.run("DELETE FROM groups WHERE id = ?", id);
            for (const group of groups) this.put("groups", { ...group });
            for (const profile of profiles)
                this.put("profiles", {
                    ...profile,
                    connectors: JSON.stringify(profile.connectors),
                    skills: JSON.stringify(profile.skills),
                });
        });
    }

    memories(profileId: string): Memory[] {
        return this.all(
            "SELECT * FROM memories WHERE profileId = ? ORDER BY createdAt",
            profileId,
        ) as unknown as Memory[];
    }

    addMemory(profileId: string, content: string): string {
        const id = randomUUID().slice(0, 8);
        this.insert("memories", {
            id,
            profileId,
            content,
            createdAt: Date.now(),
        });
        return id;
    }

    /** With a profile, only a memory of that profile. */
    deleteMemory(id: string, profileId?: string): boolean {
        return profileId
            ? this.run(
                  "DELETE FROM memories WHERE id = ? AND profileId = ?",
                  id,
                  profileId,
              ) > 0
            : this.run("DELETE FROM memories WHERE id = ?", id) > 0;
    }

    // ---- connectors --------------------------------------------------------

    connectors(): StoredConnector[] {
        return this.all(
            "SELECT * FROM connectors ORDER BY name COLLATE NOCASE",
        ).map(
            (row) =>
                ({
                    ...row,
                    config: JSON.parse(row.config as string) as unknown,
                }) as StoredConnector,
        );
    }

    addConnector(input: Omit<StoredConnector, "id">): string {
        const id = `${input.type}-${randomUUID().slice(0, 8)}`;
        this.insert("connectors", {
            ...input,
            id,
            config: JSON.stringify(input.config),
        });
        return id;
    }

    renameConnector(id: string, name: string) {
        this.run("UPDATE connectors SET name = ? WHERE id = ?", name, id);
    }

    deleteConnector(id: string) {
        this.run("DELETE FROM connectors WHERE id = ?", id);
        this.run("DELETE FROM secrets WHERE key LIKE ?", `${id}:%`);
    }

    // ---- artefacts ---------------------------------------------------------

    artefacts(): Omit<StoredArtefact, "html" | "state" | "renamed">[] {
        return this.all(
            "SELECT id, title, kind, sessionId, createdAt, updatedAt FROM artefacts ORDER BY updatedAt DESC",
        ) as unknown as StoredArtefact[];
    }

    artefact(id: string): StoredArtefact | null {
        return (
            (this.get("SELECT * FROM artefacts WHERE id = ?", id) as unknown as
                | StoredArtefact
                | undefined) ?? null
        );
    }

    addArtefact(
        sessionId: string,
        title: string,
        html: string,
        kind: ArtefactKind = "html",
    ): string {
        const id = randomUUID();
        const now = Date.now();
        this.insert("artefacts", {
            id,
            title,
            sessionId,
            html,
            kind,
            createdAt: now,
            updatedAt: now,
        });
        return id;
    }

    updateArtefact(id: string, change: Partial<StoredArtefact>) {
        this.update("artefacts", id, change);
    }

    deleteArtefact(id: string) {
        this.run("DELETE FROM artefacts WHERE id = ?", id);
        this.moveArtefact(id, null);
    }

    artefactGroups(): ArtefactGroup[] {
        const places = this.all("SELECT * FROM artefactPlaces");
        return this.all("SELECT * FROM artefactGroups ORDER BY position").map(
            ({ id, name, collapsed }) => ({
                id: id as string,
                name: name as string,
                collapsed: collapsed === 1,
                artefactIds: places
                    .filter((p) => p.groupId === id)
                    .map((p) => p.artefactId as string),
            }),
        );
    }

    addArtefactGroup(name: string): string {
        const id = randomUUID();
        const { next } = this.get(
            "SELECT COALESCE(MAX(position), 0) + 1 AS next FROM artefactGroups",
        )!;
        this.insert("artefactGroups", { id, name, position: next });
        return id;
    }

    updateArtefactGroup(
        id: string,
        change: Partial<Pick<ArtefactGroup, "name" | "collapsed">>,
    ) {
        this.update("artefactGroups", id, change);
    }

    /** Its artefacts are kept. */
    deleteArtefactGroup(id: string) {
        this.run("DELETE FROM artefactGroups WHERE id = ?", id);
    }

    moveArtefact(artefactId: string, groupId: string | null) {
        if (groupId === null)
            this.run(
                "DELETE FROM artefactPlaces WHERE artefactId = ?",
                artefactId,
            );
        else
            this.run(
                "INSERT OR REPLACE INTO artefactPlaces (artefactId, groupId) VALUES (?, ?)",
                artefactId,
                groupId,
            );
    }

    // ---- triggers ----------------------------------------------------------

    triggers(): StoredTrigger[] {
        return this.all(
            "SELECT * FROM triggers ORDER BY name COLLATE NOCASE",
        ).map(
            (row) =>
                ({
                    ...row,
                    enabled: row.enabled === 1,
                    secret: this.secret(`${row.id}:hook`),
                }) as StoredTrigger,
        );
    }

    addTrigger({ secret, ...input }: Omit<StoredTrigger, "id">): string {
        const id = randomUUID();
        this.insert("triggers", { id, ...input });
        this.setSecret(`${id}:hook`, secret);
        return id;
    }

    updateTrigger(id: string, change: Partial<Omit<StoredTrigger, "secret">>) {
        this.update("triggers", id, change);
    }

    deleteTrigger(id: string) {
        this.run("DELETE FROM triggers WHERE id = ?", id);
        this.setSecret(`${id}:hook`, null);
    }

    /** What is in a webhook's address was once kept as it is. */
    private hideWebhooks() {
        const rows = this.all(
            "SELECT id, secret FROM triggers WHERE secret IS NOT NULL",
        );
        if (rows.length === 0) return;
        try {
            this.transaction(() => {
                for (const { id, secret } of rows)
                    this.setSecret(`${id}:hook`, secret as string);
                this.run("UPDATE triggers SET secret = NULL");
            });
            // Rewrites the file: what was deleted may still be in it.
            this.db.exec("VACUUM; PRAGMA wal_checkpoint(TRUNCATE);");
        } catch {
            // Without the keychain, they wait for the next start.
        }
    }

    // ---- SQL ---------------------------------------------------------------

    private all(sql: string, ...values: SQLInputValue[]): Row[] {
        return this.db.prepare(sql).all(...values) as Row[];
    }

    private get(sql: string, ...values: SQLInputValue[]): Row | undefined {
        return this.db.prepare(sql).get(...values) as Row | undefined;
    }

    private run(sql: string, ...values: SQLInputValue[]): number {
        return Number(this.db.prepare(sql).run(...values).changes);
    }

    private transaction(work: () => void) {
        this.db.exec("BEGIN");
        try {
            work();
            this.db.exec("COMMIT");
        } catch (error) {
            this.db.exec("ROLLBACK");
            throw error;
        }
    }

    /** Column names come from this file's callers, never from the window. */
    /** Inserts, or changes the row that has this id. */
    private put(table: string, row: { id: string } & Record<string, unknown>) {
        if (this.get(`SELECT 1 FROM ${table} WHERE id = ?`, row.id))
            this.update(table, row.id, row);
        else this.insert(table, row);
    }

    private insert(table: string, row: object) {
        const entries = Object.entries(row);
        this.run(
            `INSERT INTO ${table} (${entries.map(([k]) => k).join(", ")})
             VALUES (${entries.map(() => "?").join(", ")})`,
            ...entries.map(([, v]) => toSql(v)),
        );
    }

    private update(table: string, id: string, change: object) {
        const entries = Object.entries(change).filter(
            ([k, v]) => k !== "id" && v !== undefined,
        );
        if (entries.length === 0) return;
        this.run(
            `UPDATE ${table} SET ${entries.map(([k]) => `${k} = ?`).join(", ")} WHERE id = ?`,
            ...entries.map(([, v]) => toSql(v)),
            id,
        );
    }
}

const toSql = (value: unknown): SQLInputValue =>
    typeof value === "boolean"
        ? Number(value)
        : ((value ?? null) as SQLInputValue);

const toSession = ({ matched: _, ...row }: Row): StoredSession =>
    ({
        ...row,
        favorite: row.favorite === 1,
        unread: row.unread === 1,
        mentions: JSON.parse(row.mentions as string) as unknown,
    }) as StoredSession;

const toProfile = (row: Row): Profile =>
    ({
        ...row,
        memory: row.memory === 1,
        includeAll: row.includeAll === 1,
        isDefault: row.isDefault === 1,
        connectors: JSON.parse(row.connectors as string) as unknown,
        skills: JSON.parse(row.skills as string) as unknown,
    }) as Profile;
