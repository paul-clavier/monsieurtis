export const ENVS = [
    "development",
    "local",
    "staging",
    "production",
    "test",
] as const;
export type Env = (typeof ENVS)[number];

/**  APP CONFIGURATION */
export const ENV = process.env.ENV! as Env;
export const PORT = process.env.PORT ?? 8000;

export const CLIENT_HOST = process.env.CLIENT_HOST;
export const CLIENT_PORT = process.env.CLIENT_PORT;
export const CLIENT_URL = ["development", "local"].includes(ENV)
    ? `http://${CLIENT_HOST}:${CLIENT_PORT}`
    : `https://${CLIENT_HOST}`;
export const SWAGGER_URL = ["development", "local"].includes(ENV)
    ? `http://${CLIENT_HOST}:${PORT}/api`
    : `https://api.${CLIENT_HOST}`;

// Add localhost:3000 for non-production environments (local dev against remote backends)
export const CORS_ORIGINS: string[] = [CLIENT_URL, SWAGGER_URL];
if (ENV !== "production") {
    CORS_ORIGINS.push("http://localhost:3000");
}

export const SWAGGER_USER = process.env.SWAGGER_USER!;
export const SWAGGER_PASSWORD = process.env.SWAGGER_PASSWORD!;

// Database
export const DATABASE_URL = process.env.DATABASE_URL!;

export const S3_ENDPOINT = process.env.S3_ENDPOINT;
export const S3_REGION = process.env.S3_REGION ?? "us-east-1";
export const S3_BUCKET = process.env.S3_BUCKET!;
export const S3_ACCESS_KEY_ID = process.env.S3_ACCESS_KEY_ID!;
export const S3_SECRET_ACCESS_KEY = process.env.S3_SECRET_ACCESS_KEY!;
export const S3_FORCE_PATH_STYLE = process.env.S3_FORCE_PATH_STYLE === "true";
// Folder of the bucket holding photos, e.g. "photos/". The bucket is shared
// with database backups (`dbBackup/`), so photo keys stored in the database
// stay relative to this prefix.
export const S3_PHOTOS_PREFIX = process.env.S3_PHOTOS_PREFIX ?? "";

// Auth — the API is a resource server for the `linlin` Hydra client (the
// SPA), `linlin-claude` (the claude.ai connector, see `/api/mcp`) and
// `linlin-cli` (`tis linlin login`, which also calls `/api/mcp`).
export const OIDC_ISSUER_URL =
    process.env.OIDC_ISSUER_URL ?? "https://oauth.monsieurtis.com";
export const OIDC_CLIENT_ID = process.env.OIDC_CLIENT_ID ?? "linlin";
export const OIDC_MCP_CLIENT_ID =
    process.env.OIDC_MCP_CLIENT_ID ?? "linlin-claude";
export const OIDC_CLI_CLIENT_ID =
    process.env.OIDC_CLI_CLIENT_ID ?? "linlin-cli";

/** Public origin of the API, as MCP clients reach it. */
export const PUBLIC_URL = (
    process.env.PUBLIC_URL ?? "https://linlin.monsieurtis.com"
).replace(/\/+$/, "");
/** Where setups are shown in the SPA. */
export const CLIENT_SETUP_URL = (id: string) => `${PUBLIC_URL}/setups/${id}`;

/**
 * Sites the recipe importer may fetch. The server fetches on the user's
 * behalf, so it only goes where we know a recipe page is.
 */
export const RECIPE_IMPORT_HOSTS = ["julescooking.com", "www.julescooking.com"];
