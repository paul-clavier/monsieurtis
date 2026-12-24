/** MonsieurTis's public address for every Kuma's webhooks (`services/webhooks`). */
export const WEBHOOKS_URL = "https://kuma.monsieurtis.com/webhooks";

/**
 * The address to give to whoever calls a webhook. Its token says which server
 * the webhook is on, so that the public service has nothing to keep: it reads
 * it in `services/webhooks/src/domain/webhook/webhook.entity.ts`.
 */
export const webhookUrl = (serverUrl: string, secret: string): string => {
    const server = /^https:\/\/([a-z0-9-]+--kuma-[a-z0-9-]+)\.modal\.run$/.exec(
        serverUrl,
    )?.[1];
    // Not at Modal (a test): called where it is.
    if (!server) return `${serverUrl}/webhooks/${secret}`;
    const token = btoa(`${server}.${secret}`)
        .replaceAll("+", "-")
        .replaceAll("/", "_")
        .replaceAll("=", "");
    return `${WEBHOOKS_URL}/${token}`;
};
