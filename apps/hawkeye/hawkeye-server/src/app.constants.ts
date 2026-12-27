export const PORT = Number(process.env.PORT ?? 8000);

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

/** The same database, for a role that can only read what the agent may see. */
export const READER_DATABASE_URL = process.env.READER_DATABASE_URL;
export const APP_ID = "hawkeye";
/** Who signs people in, for the agent. */
export const OIDC_ISSUER_URL =
    process.env.OIDC_ISSUER_URL ?? "https://oauth.monsieurtis.com";
/** Where the agent runs. Without it, the site says that it isn't there. */
export const AGENT_URL = process.env.AGENT_URL;
/** What lets us call it, as JSON: names and values of headers. None on a laptop. */
export const AGENT_HEADERS = JSON.parse(
    process.env.AGENT_HEADERS || "{}",
) as Record<string, string>;
/** Each question is paid, or counted in what is free. */
export const QUESTIONS_PER_VISITOR = Number(
    process.env.QUESTIONS_PER_VISITOR ?? 30,
);
export const QUESTIONS_PER_DAY = Number(process.env.QUESTIONS_PER_DAY ?? 300);
/** Makes who asked a hash that nobody else can work out. */
export const VISITOR_SECRET = process.env.VISITOR_SECRET;
/** Where the site is, for the addresses that search engines get. */
export const SITE_URL =
    process.env.SITE_URL ?? "https://hawkeye.monsieurtis.com";
