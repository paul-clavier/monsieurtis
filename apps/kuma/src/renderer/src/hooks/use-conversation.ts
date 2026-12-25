import { invoke } from "#/api";
import type { Conversation, ConversationEvent } from "#shared/conversation";
import { reduceConversation } from "#shared/conversation";
import { useEffect, useState } from "react";

/** A session's conversation: what is stored, then every event since. */
export const useConversation = (id: string): Conversation | null => {
    const [conversation, setConversation] = useState<Conversation | null>(null);

    useEffect(() => {
        let open = true;
        let loaded = false;
        let early: { event: ConversationEvent; seq?: number }[] = [];
        const stop = window.kuma.onPush((message) => {
            if (message.type === "reconnected" && loaded) {
                loaded = false;
                // Not read again: what came in the meantime is still true.
                void load().catch(() => {
                    loaded = true;
                    const missed = early;
                    setConversation(
                        (state) =>
                            state &&
                            missed.reduce<Conversation>(
                                (now, e) => reduceConversation(now, e.event),
                                state,
                            ),
                    );
                });
                return;
            }
            if (message.type !== "conversation" || message.sessionId !== id)
                return;
            if (!loaded) early.push(message);
            else
                setConversation(
                    (state) =>
                        state && reduceConversation(state, message.event),
                );
        });
        const load = async () => {
            for (;;) {
                early = [];
                const state = await invoke("openSession", id);
                if (!open) return;
                const { seq } = state;
                // A server of before: read again until nothing moved.
                if (seq === undefined && early.length > 0) continue;
                loaded = true;
                // The copy already has the earlier ones.
                setConversation(
                    early
                        .filter((e) => (e.seq ?? 0) > (seq ?? 0))
                        .reduce<Conversation>(
                            (now, e) => reduceConversation(now, e.event),
                            state,
                        ),
                );
                return;
            }
        };
        setConversation(null);
        void load();
        return () => {
            open = false;
            stop();
        };
    }, [id]);

    return conversation;
};
