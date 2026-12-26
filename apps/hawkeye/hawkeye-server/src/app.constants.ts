export const PORT = Number(process.env.PORT ?? 8000);

export const APP_ID = "hawkeye";
export const OIDC_ISSUER_URL =
    process.env.OIDC_ISSUER_URL ?? "https://oauth.monsieurtis.com";

export const DATABASE_URL = process.env.DATABASE_URL!;

/** Where the files of the sources are kept: a folder, or a bucket when set. */
export const RAW_FOLDER = process.env.RAW_FOLDER ?? ".data";
export const S3_BUCKET = process.env.S3_BUCKET;
export const S3_ENDPOINT = process.env.S3_ENDPOINT;
export const S3_REGION = process.env.S3_REGION ?? "auto";
export const S3_ACCESS_KEY_ID = process.env.S3_ACCESS_KEY_ID!;
export const S3_SECRET_ACCESS_KEY = process.env.S3_SECRET_ACCESS_KEY!;
export const S3_FORCE_PATH_STYLE = process.env.S3_FORCE_PATH_STYLE === "true";
/** The bucket also holds the backups of the database (`dbBackup/`). */
export const S3_RAW_PREFIX = process.env.S3_RAW_PREFIX ?? "raw/";
