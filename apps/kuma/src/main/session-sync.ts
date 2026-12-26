/**
 * Keeps the sessions of this computer online too, through Kuma's own server,
 * which knows the user by their sign-in. A session goes there once nothing was
 * said for 10 minutes, and then only what is new. The conversations that weren't
 * used for 30 days are only there.
 */
import { conversationFromSession } from "#shared/conversation";
import type { SyncState } from "#shared/types";
import { createHash } from "node:crypto";
import {
    readFileSync,
    renameSync,
    rmSync,
    statSync,
    utimesSync,
    writeFileSync,
} from "node:fs";
import { basename, join } from "node:path";
import { paths } from "./paths";
import type { SessionDetails } from "./session-copy";
import {
    fromRecoveryKey,
    newKey,
    packDetails,
    packPart,
    seal,
    toRecoveryKey,
    unpackDetails,
    unpackPart,
    unseal,
} from "./session-copy";
import type { Sessions } from "./sessions";
import type { Store, StoredCopy, StoredSession } from "./store";

const DAY = 24 * 60 * 60_000;
export const KEPT_HERE = 30 * DAY;
/** A session that is quiet for this long goes up. */
const IDLE = 10 * 60_000;
/** To hear of the other computers. */
const EVERY = 60 * 60_000;
/** After a change: others often follow. */
const SOON = 10_000;
/** After something failed. */
const RETRY = 10 * 60_000;
/** After it went well. */
const PAUSE = 60_000;
const TIMEOUT = 120_000;
/** Of a conversation, what goes up at once. The server takes 5 MB. */
const PIECE = 4 * 1024 * 1024;

/** What is encrypted to tell the recovery key from a wrong one. */
const PROOF = "key-proof";

const SECRET = "sync";
/** The user has the recovery key somewhere else too. */
const KEY_KEPT = "sync-key-kept";

/** What the server says of a session. */
interface Online {
    id: string;
    /** Where each part starts. */
    parts: number[];
    /** Where the next one goes. */
    offset: number;
    detailsTag: string | null;
    deleted: boolean;
}

export interface Account {
    user: string;
    token: string;
}

/** It went on both here and on another computer. */
class ChangedTwiceError extends Error {
    constructor(title: string) {
        super(
            `"${title}" went on on two computers: it isn't uploaded any more`,
        );
    }
}

class DeletedElsewhereError extends Error {
    constructor(title: string) {
        super(
            `"${title}" was deleted on another computer, but went on here: it is only here now`,
        );
    }
}

export class SessionSync {
    private busy = false;
    private error: string | null = null;
    private timer: NodeJS.Timeout | null = null;
    private timerAt = 0;
    private hourly: NodeJS.Timeout | null = null;
    /** Something failed: not again before. */
    private notBefore = 0;
    /** One thing at a time. */
    private last: Promise<unknown> = Promise.resolve();

    constructor(
        private readonly options: {
            store: Store;
            sessions: Pick<Sessions, "isOpen" | "forget" | "remove">;
            /** The gateway. */
            url: string;
            /** Who is signed in to Kuma. */
            account: () => Promise<Account | null>;
            changed: (topic: "state" | "sessions") => void;
            idleMs?: number;
        },
    ) {}

    state(): SyncState {
        const setup = this.setup();
        return {
            status: !setup
                ? "off"
                : this.busy
                  ? "busy"
                  : this.error
                    ? "error"
                    : "on",
            error: this.error,
            keyKept: this.options.store.setting(KEY_KEPT) !== null,
        };
    }

    watch() {
        this.hourly ??= setInterval(() => this.runAt(0), EVERY);
        this.runAt(0);
    }

    close() {
        if (this.timer) clearTimeout(this.timer);
        if (this.hourly) clearInterval(this.hourly);
        this.timer = this.hourly = null;
    }

    /** Something changed here: it goes up when its time has come. */
    soon() {
        // Not watching: nobody is signed in.
        if (!this.hourly || !this.setup()) return;
        const due = this.due();
        if (due !== null) this.runAt(due);
    }

    private runAt(time: number) {
        if (!this.setup()) return;
        const at = Math.max(time, this.notBefore, Date.now() + SOON);
        if (this.timer) {
            if (this.timerAt <= at) return;
            clearTimeout(this.timer);
        }
        this.timerAt = at;
        this.timer = setTimeout(() => {
            this.timer = null;
            void this.run().catch(() => undefined);
        }, at - Date.now()).unref();
    }

    /** When the next one has to go up. */
    private due(): number | null {
        const { store, sessions } = this.options;
        const times = store.copies().some((c) => c.deleted) ? [0] : [];
        for (const session of store.sessions()) {
            if (!session.piFile || sessions.isOpen(session.id)) continue;
            const known = store.copy(session.id);
            const file = statIfThere(session.piFile);
            if (file && file.size !== (known?.length ?? 0))
                times.push(this.quietFrom(session));
            else if (known && known.details !== detailsOf(session))
                times.push(0);
        }
        return times.length > 0 ? Math.min(...times) : null;
    }

    private quietFrom({ updatedAt, piFile }: StoredSession): number {
        const written = (piFile && statIfThere(piFile)?.mtimeMs) || 0;
        return Math.max(updatedAt, written) + (this.options.idleMs ?? IDLE);
    }

    /** False: the sessions of another computer are there, and need their key. */
    turnOn(recoveryKey?: string): Promise<boolean> {
        return this.inTurn(async () => {
            if (this.setup()) return true;
            const { store } = this.options;
            const account = await this.signedIn();
            const { hasKeyProof } = await this.list(account);
            let key: Buffer;
            if (hasKeyProof) {
                if (!recoveryKey) return false;
                key = fromRecoveryKey(recoveryKey);
                const proof = await this.get(account, "/key-proof");
                try {
                    unseal(key, PROOF, proof);
                } catch {
                    throw new Error(
                        "This is the recovery key of other sessions",
                    );
                }
            } else {
                key = newKey();
                await this.ask(
                    account,
                    "PUT",
                    "/key-proof",
                    seal(key, PROOF, Buffer.from("kuma")),
                );
            }
            store.clearCopies();
            store.setSetting(KEY_KEPT, hasKeyProof ? "1" : null);
            store.setSecret(
                SECRET,
                JSON.stringify({
                    key: key.toString("base64"),
                    user: account.user,
                }),
            );
            this.notBefore = 0;
            void this.run().catch(() => undefined);
            return true;
        });
    }

    /** What the user keeps: without it, nobody can read the copies. */
    recoveryKey(): string {
        const setup = this.setup();
        if (!setup) throw new Error("Sessions aren't uploaded");
        this.options.store.setSetting(KEY_KEPT, "1");
        this.options.changed("state");
        return toRecoveryKey(setup.key);
    }

    /** Every session is here again first. The copies stay, or are deleted. */
    turnOff({ deleteCopies }: { deleteCopies: boolean }): Promise<void> {
        return this.inTurn(async () => {
            const { store } = this.options;
            if (!this.setup()) return;
            const account = await this.signedIn();
            // Deleted from another computer: there is nothing to bring back.
            const { hasKeyProof } = await this.list(account);
            for (const session of store.sessions())
                if (hasKeyProof && this.isAway(session))
                    await this.fetch(session.id);
            if (deleteCopies) await this.ask(account, "DELETE", "");
            store.setSecret(SECRET, null);
            store.setSetting(KEY_KEPT, null);
            store.clearCopies();
            this.error = null;
        });
    }

    /** Brings back a conversation that is only online. */
    async fetch(id: string): Promise<void> {
        const { store } = this.options;
        const account = await this.signedIn();
        const { key } = this.setup()!;
        const session = store.session(id);
        const known = store.copy(id);
        if (!session?.piFile || !known) throw new Error("It isn't online");
        const there = await this.look(account, id);
        if (there.deleted)
            throw new Error("This session was deleted on another computer");
        const { lines, more } = await this.download(
            account,
            key,
            id,
            there.parts,
        );
        if (more) throw new Error("Another computer is still uploading it");
        // It counts as used today.
        this.write(session.piFile, lines, Date.now());
        store.saveCopy(id, {
            ...known,
            offset: there.offset,
            length: lines.length,
            hash: hashOf(lines),
        });
    }

    /** All that has to go up, come down or leave this computer. */
    run(): Promise<void> {
        return this.inTurn(async () => {
            const setup = this.setup();
            if (!setup) return;
            const account = await this.signedIn();
            const { hasKeyProof, sessions } = await this.list(account);
            if (!hasKeyProof)
                throw new Error(
                    "The online copies were deleted. Turn this off, then on again",
                );
            const online = new Map(sessions.map((o) => [o.id, o]));
            const problems: Error[] = [];
            /** One that fails doesn't stop the others. */
            const each = async (work: () => Promise<void>) => {
                try {
                    await work();
                } catch (error) {
                    problems.push(error as Error);
                }
            };
            for (const { id, offset } of this.options.store
                .copies()
                .filter((c) => c.deleted))
                await each(async () => {
                    const there = online.get(id);
                    // It went on on another computer since: it comes back.
                    if (there && !there.deleted && there.offset === offset) {
                        await this.ask(account, "DELETE", `/${id}`);
                        online.delete(id);
                    }
                    this.options.store.forgetCopy(id);
                });
            for (const there of online.values())
                await each(() => this.takeIn(account, setup.key, there));
            for (const { id } of this.options.store.sessions())
                await each(() => this.sendUp(account, setup.key, id, online));
            this.tidy(online);
            if (problems[0]) throw problems[0];
        }).finally(() => {
            this.notBefore = Math.max(this.notBefore, Date.now() + PAUSE);
            this.soon();
        });
    }

    /** What another computer added or changed. */
    private async takeIn(account: Account, key: Buffer, there: Online) {
        const { store, sessions, changed } = this.options;
        const { id, offset, detailsTag } = there;
        const known = store.copy(id);
        const here = store.session(id);
        if (sessions.isOpen(id)) return;
        const file = here?.piFile ?? null;
        const content = file ? readIfThere(file) : null;
        const isNew = content !== null && !isWhole(content, known);
        if (there.deleted) {
            if (!here) return;
            if (isNew) throw new DeletedElsewhereError(here.title);
            sessions.remove(id);
            store.forgetCopy(id);
            changed("sessions");
            return;
        }
        if (known?.offset === offset && known.detailsTag === detailsTag) return;
        // The other computer isn't done with it.
        if (offset === 0 || (!here && !detailsTag)) return;

        const details =
            detailsTag && detailsTag !== known?.detailsTag
                ? unpackDetails(
                      key,
                      id,
                      await this.get(account, `/${id}/details`),
                  )
                : null;
        // Only what isn't here yet, when what is here is what was there.
        const start =
            content && known && known.offset <= offset && begins(content, known)
                ? known
                : { offset: 0, length: 0 };
        const added = await this.download(
            account,
            key,
            id,
            there.parts.filter((at) => at >= start.offset),
        );
        const lines =
            content && !added.restarted
                ? Buffer.concat([
                      content.subarray(0, start.length),
                      added.lines,
                  ])
                : added.lines;

        // Things may have happened in the meantime: the next time, then.
        const now = store.session(id);
        const after = file ? readIfThere(file) : null;
        if (sessions.isOpen(id) || Boolean(here) !== Boolean(now)) return;
        if (after ? !content?.equals(after) : content) return;

        // The same up to there: this one has all of it, and more.
        const isAhead = isNew && startsWith(content, lines);
        // The rest will come, and may be this computer's own.
        if (added.more && !isAhead) return;
        if (isNew && !isAhead && !startsWith(lines, content))
            throw new ChangedTwiceError(here!.title);

        const copy = {
            offset,
            length: lines.length,
            hash: hashOf(lines),
            detailsTag,
            details: details ? JSON.stringify(details) : (known?.details ?? ""),
        };
        if (details) {
            const { file: name, ...shown } = now
                ? merge(toDetails(now), details, known?.details)
                : details;
            if (now) store.updateSession(id, shown);
            else
                store.takeSession({
                    ...shown,
                    id,
                    piFile: join(paths.sessions, name),
                });
        }
        const session = store.session(id)!;
        if (!isAhead && !content?.equals(lines)) {
            // As old as it is, so that it leaves again if it is old.
            const usedAt = details?.updatedAt ?? session.updatedAt;
            this.write(session.piFile!, lines, usedAt);
            store.setMessages(id, messagesOf(lines));
            sessions.forget(id);
        }
        store.saveCopy(id, copy);
        changed("sessions");
    }

    /** What was said since the last time, once it is quiet. */
    private async sendUp(
        account: Account,
        key: Buffer,
        id: string,
        online: Map<string, Online>,
    ) {
        const { store, sessions } = this.options;
        const session = store.session(id);
        if (!session?.piFile || sessions.isOpen(id)) return;
        const there = online.get(id);
        const saved = store.copy(id);
        // Something of another computer that couldn't be taken in: it stays.
        if (there && (there.deleted || there.offset !== (saved?.offset ?? 0)))
            return;
        let known = there ? saved : null;
        const content = readIfThere(session.piFile);
        if (content && !isWhole(content, known)) {
            if (this.quietFrom(session) > Date.now()) return;
            let restart = known !== null && !begins(content, known);
            let length = restart ? 0 : (known?.length ?? 0);
            let offset = known?.offset ?? 0;
            while (length < content.length) {
                const lines = content.subarray(length, length + PIECE);
                offset = await this.append(
                    account,
                    id,
                    offset,
                    packPart(key, id, offset, {
                        restart,
                        lines,
                        more: length + lines.length < content.length,
                    }),
                );
                restart = false;
                length += lines.length;
                known = {
                    offset,
                    length,
                    hash: hashOf(content.subarray(0, length)),
                    detailsTag: known?.detailsTag ?? null,
                    details: known?.details ?? "",
                    deleted: false,
                };
                store.saveCopy(id, known);
                if (!store.session(id)) return;
            }
            online.set(id, {
                id,
                parts: [],
                offset,
                detailsTag: known?.detailsTag ?? null,
                deleted: false,
            });
        }
        const details = detailsOf(session);
        if (!known || known.details === details) return;
        const answer = await this.ask(
            account,
            "PUT",
            `/${id}/details`,
            packDetails(key, id, toDetails(session)),
        );
        const { tag } = JSON.parse(answer.toString()) as { tag: string };
        store.saveCopy(id, { ...known, detailsTag: tag, details });
    }

    /** Conversations that weren't used for long, when they are surely online. */
    private tidy(online: Map<string, Online>) {
        const { store, sessions } = this.options;
        // Until then this computer is the only one that can read them.
        if (store.setting(KEY_KEPT) === null) return;
        for (const { id, piFile } of store.sessions()) {
            const known = store.copy(id);
            const there = online.get(id);
            const file = piFile && statIfThere(piFile);
            if (
                !file ||
                file.mtimeMs > Date.now() - KEPT_HERE ||
                sessions.isOpen(id) ||
                there?.deleted ||
                there?.offset !== known?.offset ||
                !isWhole(readFileSync(piFile), known)
            )
                continue;
            rmSync(piFile);
            sessions.forget(id);
        }
    }

    private isAway({ id, piFile }: StoredSession): boolean {
        return (
            piFile !== null &&
            this.options.store.copy(id) !== null &&
            !statIfThere(piFile)
        );
    }

    private write(file: string, lines: Buffer, usedAt: number) {
        const partial = `${file}.part`;
        writeFileSync(partial, lines, { mode: 0o600 });
        utimesSync(partial, usedAt / 1000, usedAt / 1000);
        renameSync(partial, file);
    }

    private setup(): { key: Buffer; user: string } | null {
        const secret = this.options.store.secret(SECRET);
        if (!secret) return null;
        const { key, user } = JSON.parse(secret) as Record<
            "key" | "user",
            string
        >;
        return { key: Buffer.from(key, "base64"), user };
    }

    private async signedIn(): Promise<Account> {
        const account = await this.options.account();
        if (!account) throw new Error("Sign in to MonsieurTis first");
        const setup = this.setup();
        if (setup && setup.user !== account.user)
            throw new Error("Another account uploads this computer's sessions");
        return account;
    }

    private inTurn<T>(work: () => Promise<T>): Promise<T> {
        const turn = this.last.then(async () => {
            this.busy = true;
            this.options.changed("state");
            try {
                const result = await work();
                this.error = null;
                this.notBefore = 0;
                return result;
            } catch (error) {
                this.error = messageOf(error);
                this.notBefore = Date.now() + RETRY;
                throw new Error(this.error);
            } finally {
                this.busy = false;
                this.options.changed("state");
            }
        });
        this.last = turn.catch(() => undefined);
        return turn;
    }

    // ---- Kuma's server -------------------------------------------------------

    private async ask(
        { token }: Account,
        method: string,
        path: string,
        body?: Buffer,
        headers?: Record<string, string>,
    ): Promise<Buffer> {
        const response = await fetch(`${this.options.url}/sessions${path}`, {
            method,
            headers: {
                authorization: `Bearer ${token}`,
                ...(body ? { "content-type": "application/octet-stream" } : {}),
                ...headers,
            },
            ...(body ? { body: new Uint8Array(body) } : {}),
            signal: AbortSignal.timeout(TIMEOUT),
        });
        const answer = Buffer.from(await response.arrayBuffer());
        if (response.ok) return answer;
        throw new Error(
            refusalOf(answer) ?? `Kuma's server failed (${response.status})`,
        );
    }

    private async list(
        account: Account,
    ): Promise<{ hasKeyProof: boolean; sessions: Online[] }> {
        const answer = await this.ask(account, "GET", "");
        return JSON.parse(answer.toString()) as {
            hasKeyProof: boolean;
            sessions: Online[];
        };
    }

    private async look(account: Account, id: string): Promise<Online> {
        const answer = await this.ask(account, "GET", `/${id}`);
        return JSON.parse(answer.toString()) as Online;
    }

    private get(account: Account, path: string): Promise<Buffer> {
        return this.ask(account, "GET", path);
    }

    /** Gives where the next part goes. */
    private async append(
        account: Account,
        id: string,
        offset: number,
        part: Buffer,
    ): Promise<number> {
        const answer = await this.ask(account, "PATCH", `/${id}`, part, {
            "upload-offset": String(offset),
        });
        return (JSON.parse(answer.toString()) as { offset: number }).offset;
    }

    private async download(
        account: Account,
        key: Buffer,
        id: string,
        parts: number[],
    ): Promise<{ lines: Buffer; restarted: boolean; more: boolean }> {
        let all: Buffer[] = [];
        let restarted = false;
        let isLast = true;
        for (const offset of parts) {
            const { restart, more, lines } = unpackPart(
                key,
                id,
                offset,
                await this.get(account, `/${id}/parts/${offset}`),
            );
            if (restart) {
                all = [];
                restarted = true;
            }
            all.push(lines);
            isLast = !more;
        }
        return { lines: Buffer.concat(all), restarted, more: !isLast };
    }
}

/** Why the server refused, when it says so. */
const refusalOf = (answer: Buffer): string | null => {
    try {
        const { message } = JSON.parse(answer.toString()) as {
            message?: unknown;
        };
        return typeof message === "string" && message ? message : null;
    } catch {
        return null;
    }
};

const messageOf = (error: unknown): string => {
    const { name, message } = error as Error;
    return name === "TimeoutError" || message === "fetch failed"
        ? "Kuma's server can't be reached"
        : message;
};

const statIfThere = (file: string) =>
    statSync(file, { throwIfNoEntry: false }) ?? null;

const readIfThere = (file: string) =>
    statIfThere(file) ? readFileSync(file) : null;

const hashOf = (data: string | Buffer) =>
    createHash("sha256").update(data).digest("hex");

const startsWith = (long: Buffer, short: Buffer) =>
    long.subarray(0, short.length).equals(short);

/** What is online is the start of this. */
const begins = (content: Buffer, { length, hash }: StoredCopy) =>
    content.length >= length && hashOf(content.subarray(0, length)) === hash;

/** What is online is all of this. */
const isWhole = (content: Buffer, known: StoredCopy | null) =>
    known !== null && content.length === known.length && begins(content, known);

const toDetails = (session: StoredSession): SessionDetails => ({
    kind: session.kind,
    title: session.title,
    folder: session.folder,
    profileId: session.profileId,
    favorite: session.favorite,
    model: session.model,
    mentions: session.mentions,
    createdAt: session.createdAt,
    updatedAt: session.updatedAt,
    file: basename(session.piFile!),
});

const detailsOf = (session: StoredSession) =>
    JSON.stringify(toDetails(session));

/** Each computer may have changed some: a new title here, a new model there. */
const merge = (
    here: SessionDetails,
    there: SessionDetails,
    before: string | undefined,
): SessionDetails => {
    // Never the same here: the ones used last win.
    if (!before) return here.updatedAt > there.updatedAt ? here : there;
    const known = JSON.parse(before) as SessionDetails;
    const isSame = (name: keyof SessionDetails) =>
        JSON.stringify(here[name]) === JSON.stringify(known[name]);
    const changedHere = Object.fromEntries(
        Object.entries(here).filter(
            ([name]) => !isSame(name as keyof SessionDetails),
        ),
    );
    return {
        ...there,
        ...changedHere,
        updatedAt: Math.max(here.updatedAt, there.updatedAt),
    };
};

/** What the search looks in. */
const messagesOf = (lines: Buffer): string[] =>
    conversationFromSession(lines.toString()).items.flatMap((item) =>
        item.type === "user"
            ? [item.text]
            : item.type === "assistant"
              ? item.blocks.flatMap((b) => (b.type === "text" ? [b.text] : []))
              : [],
    );
