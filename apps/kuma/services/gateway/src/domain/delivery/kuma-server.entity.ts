/** One user's Kuma server, and what opens the part of it that is called. */
export interface KumaServer {
    /** The server's name at Modal, e.g. `someone--kuma-kuma-web`. */
    name: string;
    secret: string;
}

/**
 * Reads a token: `<server>.<secret>` in base64url, as Kuma writes it
 * (`apps/kuma/src/shared/webhook.ts`). Only a name of Kuma's server is accepted,
 * so nothing else can be called through here.
 */
export const parseServerToken = (token: string): KumaServer | null => {
    if (!/^[\w-]{20,300}$/.test(token)) return null;
    const [, name, secret] =
        /^([a-z0-9][a-z0-9-]*--kuma-[a-z0-9-]*[a-z0-9])\.([\w-]{16,100})$/.exec(
            Buffer.from(token, "base64url").toString("latin1"),
        ) ?? [];
    // Longer than a DNS label can be.
    if (!name || !secret || name.length > 63) return null;
    return { name, secret };
};
