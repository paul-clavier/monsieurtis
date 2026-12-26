import type { KumaServer } from "./kuma-server.entity";

export interface KumaServerCall {
    /** The same at every attempt, so that a server runs it once. */
    id: string;
    contentType?: string;
    body?: Buffer;
}

/** The server's status code, or `null` when it can't answer right now. */
type Answer = Promise<number | null>;

export interface KumaServerClient {
    /** `timeoutMs`: how long to wait for it, if not until it woke up. */
    callWebhook: (
        server: KumaServer,
        call: KumaServerCall,
        timeoutMs?: number,
    ) => Answer;
    startRoutine: (
        server: KumaServer,
        routineId: string,
        call: KumaServerCall,
    ) => Answer;
    /** Whether this secret is the one the server gave to the clock. */
    knowsClock: (server: KumaServer) => Answer;
}
