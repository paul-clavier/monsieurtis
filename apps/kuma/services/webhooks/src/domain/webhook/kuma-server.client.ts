import type { WebhookCall, WebhookTarget } from "./webhook.entity";

export interface KumaServerClient {
    /** The server's status code, or `null` when it can't answer right now. */
    call: (target: WebhookTarget, call: WebhookCall) => Promise<number | null>;
}
