import { askAgent } from "@/api/agent";
import { readTurns } from "@/api/browser-db";
import type { Turn } from "@/utils/conversation";
import { addEvent, asLeft, startTurn, toMessages } from "@/utils/conversation";
import { useCallback, useEffect, useRef, useState } from "react";

type Keep = (id: string, turns: Turn[]) => Promise<void>;

/** A conversation, kept as it goes. */
export function useAgent(keep: Keep) {
    const [turns, setTurns] = useState<Turn[]>([]);
    const id = useRef<string | null>(null);
    const running = useRef<AbortController | null>(null);
    const isRunning = turns.at(-1)?.isDone === false;
    useEffect(() => () => running.current?.abort(), []);

    /** Leaves this conversation for another one. */
    const change = (nextId: string | null, next: Turn[]) => {
        running.current?.abort();
        running.current = null;
        id.current = nextId;
        setTurns(next);
    };

    const ask = useCallback(
        async (question: string) => {
            const controller = new AbortController();
            running.current = controller;
            const conversation = (id.current ??= crypto.randomUUID());
            let turn = startTurn(question);
            const show = (next: Turn) => {
                turn = next;
                // Another conversation may be on the page by now.
                if (running.current === controller) setTurns([...turns, turn]);
            };
            show(turn);
            // Now too, in case the page is closed before the answer.
            void keep(conversation, [...turns, turn]);
            try {
                const messages = toMessages(turns, question);
                for await (const event of askAgent(
                    { messages },
                    controller.signal,
                )) {
                    show(addEvent(turn, event));
                }
            } catch (error) {
                const message = controller.signal.aborted
                    ? "Stopped."
                    : (error as Error).message;
                show({ ...turn, error: message });
            }
            show({ ...turn, isDone: true });
            void keep(conversation, [...turns, turn]);
        },
        [turns, keep],
    );
    return {
        turns,
        isRunning,
        ask,
        stop: () => running.current?.abort(),
        clear: () => change(null, []),
        open: async (nextId: string) =>
            change(nextId, asLeft(await readTurns(nextId).catch(() => []))),
    };
}
