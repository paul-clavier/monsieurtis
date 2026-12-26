import { APPS, OIDC_ISSUER_URL, PUBLIC_URL } from "@/app.constants";

const RESOURCE = `${PUBLIC_URL}/mcp`;

/** Reading and writing in each app. Never what only its admins do. */
const SCOPES = [
    "openid",
    "offline_access",
    ...APPS.flatMap(({ id }) => [`${id}:read`, `${id}:write`]),
];

/** Where an MCP client reads how to sign in (RFC 9728). */
export const PROTECTED_RESOURCE_METADATA = {
    resource: RESOURCE,
    resource_name: "MonsieurTis",
    authorization_servers: [OIDC_ISSUER_URL],
    scopes_supported: SCOPES,
    bearer_methods_supported: ["header"],
};

export const WWW_AUTHENTICATE = `Bearer resource_metadata="${PUBLIC_URL}/.well-known/oauth-protected-resource/mcp", scope="${SCOPES.join(" ")}"`;
