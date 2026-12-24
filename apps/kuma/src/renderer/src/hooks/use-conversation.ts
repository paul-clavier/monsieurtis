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
        let early: ConversationEvent[] = [];
        const stop = window.kuma.onPush((message) => {
            if (message.type !== "conversation" || message.sessionId !== id)
                return;
            // The copy being read may already include these: they are dropped.
            if (!loaded) early.push(message.event);
            else
                setConversation(
                    (state) =>
                        state && reduceConversation(state, message.event),
                );
        });
        const load = async () => {
            // Read again if something moved meanwhile, to neither miss nor
            // repeat an event.
            for (;;) {
                early = [];
                const state = await invoke("openSession", id);
                if (!open) return;
                if (early.length > 0) continue;
                loaded = true;
                setConversation(state);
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
