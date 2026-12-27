import type { Turn } from "@/utils/conversation";
import type { DBSchema, IDBPDatabase } from "idb";
import { openDB } from "idb";

/** What this browser keeps, and the server never sees. Each row has an owner. */
interface HawkeyeDb extends DBSchema {
    queries: {
        key: [owner: string, sql: string];
        value: { owner: string; sql: string; at: number };
        indexes: { newest: [owner: string, at: number] };
    };
    conversations: {
        key: string;
        value: Conversation;
        indexes: { newest: [owner: string, at: number] };
    };
    /** Apart, as they hold rows: the list of conversations doesn't read them. */
    turns: { key: string; value: Turn[] };
}

export interface Conversation {
    id: string;
    owner: string;
    /** Its first question. */
    title: string;
    at: number;
}

const MOST_QUERIES = 100;
const MOST_CONVERSATIONS = 50;

let opened: Promise<IDBPDatabase<HawkeyeDb>> | null = null;

function open() {
    const forget = () => (opened = null);
    opened ??= openDB<HawkeyeDb>("hawkeye", 1, {
        upgrade(db) {
            db.createObjectStore("queries", {
                keyPath: ["owner", "sql"],
            }).createIndex("newest", ["owner", "at"]);
            db.createObjectStore("conversations", {
                keyPath: "id",
            }).createIndex("newest", ["owner", "at"]);
            db.createObjectStore("turns");
        },
        // Another tab has a newer version of the site.
        blocking: (_current, _next, event) => {
            forget();
            (event.target as IDBDatabase).close();
        },
        terminated: forget,
    }).catch((error: unknown) => {
        forget();
        throw error;
    });
    return opened;
}

const allOf = (owner: string) =>
    IDBKeyRange.bound([owner, -Infinity], [owner, Infinity]);

/** The last ones first. */
export async function listQueries(owner: string): Promise<string[]> {
    const db = await open();
    const rows = await db.getAllFromIndex("queries", "newest", allOf(owner));
    return rows.map(({ sql }) => sql).reverse();
}

/** Run again, a query goes back to the top. */
export async function keepQuery(owner: string, sql: string): Promise<void> {
    const tx = (await open()).transaction("queries", "readwrite");
    await tx.store.put({ owner, sql: sql.trim(), at: Date.now() });
    const keys = await tx.store.index("newest").getAllKeys(allOf(owner));
    await Promise.all(
        keys.slice(0, -MOST_QUERIES).map((key) => tx.store.delete(key)),
    );
    await tx.done;
}

export async function forgetQueries(
    owner: string,
    queries: string[],
): Promise<void> {
    const tx = (await open()).transaction("queries", "readwrite");
    await Promise.all(queries.map((sql) => tx.store.delete([owner, sql])));
    await tx.done;
}

/** The last ones first. */
export async function listConversations(
    owner: string,
): Promise<Conversation[]> {
    const db = await open();
    const rows = await db.getAllFromIndex(
        "conversations",
        "newest",
        allOf(owner),
    );
    return rows.reverse();
}

export const readTurns = async (id: string): Promise<Turn[]> =>
    (await (await open()).get("turns", id)) ?? [];

export async function keepConversation(
    { id, owner }: Pick<Conversation, "id" | "owner">,
    turns: Turn[],
): Promise<void> {
    const tx = (await open()).transaction(
        ["conversations", "turns"],
        "readwrite",
    );
    const conversations = tx.objectStore("conversations");
    const title = turns[0]!.question;
    await conversations.put({ id, owner, title, at: Date.now() });
    await tx.objectStore("turns").put(turns, id);
    const keys = await conversations.index("newest").getAllKeys(allOf(owner));
    await Promise.all(
        keys
            .slice(0, -MOST_CONVERSATIONS)
            .flatMap((old) => [
                conversations.delete(old),
                tx.objectStore("turns").delete(old),
            ]),
    );
    await tx.done;
}

export async function forgetConversations(ids: string[]): Promise<void> {
    const tx = (await open()).transaction(
        ["conversations", "turns"],
        "readwrite",
    );
    await Promise.all(
        ids.flatMap((id) => [
            tx.objectStore("conversations").delete(id),
            tx.objectStore("turns").delete(id),
        ]),
    );
    await tx.done;
}
