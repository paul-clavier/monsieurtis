const need = (name: string): string => {
    const value = process.env[name];
    if (!value) throw new Error(`${name} is missing`);
    return value;
};

export const DATABASE_URL = need("DATABASE_URL");

/** What wakes this service up later: see `@monsieurtis/task-queue`. */
export const TASK_QUEUE_URL = need("TASK_QUEUE_URL");

/** Where people find this service. */
export const PUBLIC_URL =
    process.env.PUBLIC_URL ?? "https://kuma.monsieurtis.com";

/** Who signs the users of Kuma in. */
export const OIDC_ISSUER_URL =
    process.env.OIDC_ISSUER_URL ?? "https://oauth.monsieurtis.com";
export const OIDC_CLIENT_ID = process.env.OIDC_CLIENT_ID ?? "kuma";

/** Where the versions of the app and the sessions of the users are. Without it, the rest still works. */
export const S3 = process.env.S3_ACCESS_KEY_ID
    ? {
          endpoint: need("S3_ENDPOINT"),
          region: process.env.S3_REGION ?? "auto",
          bucket: need("S3_BUCKET"),
          forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
          credentials: {
              accessKeyId: process.env.S3_ACCESS_KEY_ID,
              secretAccessKey: need("S3_SECRET_ACCESS_KEY"),
          },
      }
    : null;
