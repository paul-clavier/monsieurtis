import {
    forgetConversations,
    forgetQueries,
    keepConversation,
    keepQuery,
    listConversations,
    listQueries,
} from "@/api/browser-db";
import type { Turn } from "@/utils/conversation";
import { useAuth } from "@monsieurtis/ory-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";

/**
 * A list that this browser keeps for who is signed in. Some browsers refuse to
 * keep anything: then it is empty, and the page works without.
 */
function useKept<T>(name: string, list: (owner: string) => Promise<T[]>) {
    const owner = useAuth().user?.sub ?? "";
    const client = useQueryClient();
    const { data } = useQuery({
        queryKey: ["kept", name, owner],
        queryFn: () => list(owner),
        enabled: !!owner,
        // Another tab may have added some.
        staleTime: 0,
        networkMode: "always",
        retry: false,
    });
    const change = useCallback(
        async (write: (owner: string) => Promise<void>) => {
            if (!owner) return;
            await write(owner).catch(() => undefined);
            await client.invalidateQueries({ queryKey: ["kept", name] });
        },
        [client, name, owner],
    );
    return { items: data ?? [], change };
}

export function useQueryHistory() {
    const { items, change } = useKept("queries", listQueries);
    return {
        queries: items,
        keep: (sql: string) => change((owner) => keepQuery(owner, sql)),
        forget: (queries: string[]) =>
            change((owner) => forgetQueries(owner, queries)),
    };
}

export function useConversations() {
    const { items, change } = useKept("conversations", listConversations);
    const keep = useCallback(
        (id: string, turns: Turn[]) =>
            change((owner) => keepConversation({ id, owner }, turns)),
        [change],
    );
    return {
        conversations: items,
        keep,
        forget: (ids: string[]) => change(() => forgetConversations(ids)),
    };
}
