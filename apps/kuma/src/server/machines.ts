import type { Machines } from "./sandboxes";

/**
 * Sandboxes, asked of the small service next to this one: only it holds what
 * can create them (`modal/server.py`).
 */
export const httpMachines = (
    url: string,
): Machines & {
    forget: (sessionId: string) => Promise<void>;
    wakeAt: (time: number | null) => Promise<void>;
} => {
    const call = async (path: string, body: object) => {
        const response = await fetch(`${url}${path}`, {
            method: "POST",
            body: JSON.stringify(body),
        });
        const answer = (await response.json()) as {
            machine?: string;
            error?: string;
        };
        if (!response.ok)
            throw new Error(answer.error ?? "The sandbox couldn't be created");
        return answer;
    };
    return {
        start: async (input) => (await call("/start", input)).machine!,
        stop: async (machine) => void (await call("/stop", { machine })),
        /** When the server has to be awake, whatever happens until then. */
        wakeAt: async (time) => void (await call("/wake_at", { time })),
        /** Deletes the files of a session. */
        forget: async (sessionId) =>
            void (await call("/forget", { sessionId })),
    };
};
