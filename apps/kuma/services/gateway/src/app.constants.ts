const need = (name: string): string => {
    const value = process.env[name];
    if (!value) throw new Error(`${name} is missing`);
    return value;
};

export const DATABASE_URL = need("DATABASE_URL");

/** What wakes this service up later: see `@monsieurtis/task-queue`. */
export const TASK_QUEUE_URL = need("TASK_QUEUE_URL");

/** Who signs the users of Kuma in. */
export const OIDC_ISSUER_URL =
    process.env.OIDC_ISSUER_URL ?? "https://oauth.monsieurtis.com";
export const OIDC_CLIENT_ID = process.env.OIDC_CLIENT_ID ?? "kuma";
