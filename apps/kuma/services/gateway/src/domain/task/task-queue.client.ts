import type { KumaServerCall } from "@/domain/delivery/kuma-server.client";

export interface WebhookTask {
    /** Names the server, and opens it: never logged. */
    token: string;
    call: KumaServerCall;
}

/**
 * Work for later. This service sleeps between two calls, so nothing can wait in
 * its memory: the queue calls it back, and again when that fails.
 */
export interface TaskQueueClient {
    deliverWebhook: (task: WebhookTask) => Promise<void>;
    /** Once at `at` or a bit after, however often it is asked. */
    runRoutinesAt: (at: Date) => Promise<void>;
    /** Whether a call to a task's route comes from the queue. */
    isCaller: (authorization: string | undefined) => Promise<boolean>;
}
