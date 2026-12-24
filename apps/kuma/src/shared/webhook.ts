/** MonsieurTis's part of Kuma, for every user's server (`services/gateway`). */
export const GATEWAY_URL = "https://kuma.monsieurtis.com";

/**
 * Says which server is meant, and opens one part of it: the gateway has nothing
 * else to know. It reads it in
 * `services/gateway/src/domain/delivery/kuma-server.entity.ts`. `null` for a
 * server that isn't at Modal (a test), that the gateway doesn't call.
 */
export const serverToken = (
    serverUrl: string,
    secret: string,
): string | null => {
    const server = /^https:\/\/([a-z0-9-]+--kuma-[a-z0-9-]+)\.modal\.run$/.exec(
        serverUrl,
    )?.[1];
    if (!server) return null;
    return btoa(`${server}.${secret}`)
        .replaceAll("+", "-")
        .replaceAll("/", "_")
        .replaceAll("=", "");
};

/** The address to give to whoever calls a webhook. */
export const webhookUrl = (serverUrl: string, secret: string): string => {
    const token = serverToken(serverUrl, secret);
    return token
        ? `${GATEWAY_URL}/webhooks/${token}`
        : `${serverUrl}/webhooks/${secret}`;
};
