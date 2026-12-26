import type { App } from "./domain/app/app.entity";

export const PORT = Number(process.env.PORT ?? 8000);

/** The gateway as MCP clients reach it. */
export const PUBLIC_URL = (
    process.env.PUBLIC_URL ?? "https://mcp.monsieurtis.com"
).replace(/\/+$/, "");

export const OIDC_ISSUER_URL =
    process.env.OIDC_ISSUER_URL ?? "https://oauth.monsieurtis.com";
export const OIDC_CLIENT_ID = process.env.OIDC_CLIENT_ID ?? "tis-mcp";

/** The apps behind the gateway: `[{ "id": "linlin", "url": "https://…" }]`. */
export const APPS = JSON.parse(
    process.env.APPS ??
        '[{"id":"linlin","url":"https://linlin.monsieurtis.com"}]',
) as App[];
