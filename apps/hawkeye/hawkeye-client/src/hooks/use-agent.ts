import { askAgent } from "@/api/agent";
import type { Turn } from "@/utils/conversation";
import { addEvent, startTurn, toMessages } from "@/utils/conversation";
import { useCallback, useEffect, useRef, useState } from "react";

/** A conversation, that this page forgets when it is left. */
export function useAgent() {
    const [turns, setTurns] = useState<Turn[]>([]);
    const running = useRef<AbortController | null>(null);
    const isRunning = turns.at(-1)?.isDone === false;
    useEffect(() => () => running.current?.abort(), []);

    const ask = useCallback(
        async (question: string) => {
            const controller = new AbortController();
            running.current = controller;
            const change = (next: (turn: Turn) => Turn) =>
                setTurns((current) =>
                    current.map((turn, i) =>
                        i === current.length - 1 ? next(turn) : turn,
                    ),
                );
            setTurns([...turns, startTurn(question)]);
            try {
                const messages = toMessages(turns, question);
                for await (const event of askAgent(
                    { messages },
                    controller.signal,
                )) {
                    change((turn) => addEvent(turn, event));
                }
            } catch (error) {
                const message = controller.signal.aborted
                    ? "Stopped."
                    : (error as Error).message;
                change((turn) => ({ ...turn, error: message }));
            }
            change((turn) => ({ ...turn, isDone: true }));
        },
        [turns],
    );
    return {
        turns,
        isRunning,
        ask,
        stop: () => running.current?.abort(),
        clear: () => {
            running.current?.abort();
            setTurns([]);
        },
    };
}
