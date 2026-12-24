/** Where a webhook leads: one user's Kuma server, and the webhook on it. */
export interface WebhookTarget {
    /** The server's name at Modal, e.g. `someone--kuma-kuma-web`. */
    server: string;
    secret: string;
}

/** One call to a webhook. */
export interface WebhookCall {
    /** The same at every attempt, so that a server runs it once. */
    id: string;
    contentType: string | undefined;
    body: Buffer;
}

/** `null`: no answer yet, the call is still being delivered. */
export interface WebhookDelivery {
    status: number | null;
}

/**
 * Reads the token in a webhook's address: `<server>.<secret>` in base64url, as
 * Kuma writes it (`apps/kuma/src/shared/webhook.ts`). Only a name of Kuma's
 * server is accepted, so nothing else can be called through here.
 */
export const parseWebhookToken = (token: string): WebhookTarget | null => {
    if (!/^[\w-]{20,300}$/.test(token)) return null;
    const [, server, secret] =
        /^([a-z0-9][a-z0-9-]*--kuma-[a-z0-9-]*[a-z0-9])\.([\w-]{16,100})$/.exec(
            Buffer.from(token, "base64url").toString("latin1"),
        ) ?? [];
    // Longer than a DNS label can be.
    if (!server || !secret || server.length > 63) return null;
    return { server, secret };
};
