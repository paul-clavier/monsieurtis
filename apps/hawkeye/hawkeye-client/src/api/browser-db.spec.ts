import { startTurn } from "@/utils/conversation";
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
    forgetConversations,
    forgetQueries,
    keepConversation,
    keepQuery,
    listConversations,
    listQueries,
    readTurns,
} from "./browser-db";

describe("browser database", () => {
    let now = 0;
    let owner = "";
    beforeEach(() => {
        owner = crypto.randomUUID();
        vi.spyOn(Date, "now").mockImplementation(() => ++now);
    });
    afterEach(() => vi.restoreAllMocks());

    it("lists the last queries first, each once", async () => {
        for (const sql of ["SELECT 1", "SELECT 2", " SELECT 1\n"]) {
            await keepQuery(owner, sql);
        }
        expect(await listQueries(owner)).toEqual(["SELECT 1", "SELECT 2"]);
        await forgetQueries(owner, ["SELECT 1"]);
        expect(await listQueries(owner)).toEqual(["SELECT 2"]);
    });

    it("keeps the last 100 queries", async () => {
        for (let i = 1; i <= 103; i++) await keepQuery(owner, `SELECT ${i}`);
        const queries = await listQueries(owner);
        expect(queries).toHaveLength(100);
        expect(queries.at(-1)).toBe("SELECT 4");
    });

    it("shows nobody what another account did", async () => {
        await keepQuery(owner, "SELECT 1");
        await keepConversation({ id: `${owner}-1`, owner }, [startTurn("?")]);
        expect(await listQueries("someone else")).toEqual([]);
        expect(await listConversations("someone else")).toEqual([]);
    });

    it("keeps a conversation as it grows, then forgets all of it", async () => {
        const id = `${owner}-1`;
        const turns = [startTurn("Who?"), startTurn("When?")];
        await keepConversation({ id, owner }, turns.slice(0, 1));
        await keepConversation({ id: `${owner}-2`, owner }, turns.slice(1));
        await keepConversation({ id, owner }, turns);
        const list = await listConversations(owner);
        expect(list.map(({ title }) => title)).toEqual(["Who?", "When?"]);
        expect(await readTurns(id)).toEqual(turns);
        await forgetConversations([id]);
        expect(await listConversations(owner)).toHaveLength(1);
        expect(await readTurns(id)).toEqual([]);
    });

    it("keeps the last 50 conversations, and no turn of the others", async () => {
        for (let i = 1; i <= 51; i++) {
            await keepConversation({ id: `${owner}-${i}`, owner }, [
                startTurn(`${i}`),
            ]);
        }
        expect(await listConversations(owner)).toHaveLength(50);
        expect(await readTurns(`${owner}-1`)).toEqual([]);
        expect(await readTurns(`${owner}-2`)).toHaveLength(1);
    });
});
