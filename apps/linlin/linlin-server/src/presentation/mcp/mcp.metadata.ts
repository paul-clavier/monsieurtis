import { OIDC_ISSUER_URL, PUBLIC_URL } from "@/app.constants";

export const MCP_PATH = "/api/mcp";
export const MCP_RESOURCE = `${PUBLIC_URL}${MCP_PATH}`;

/**
 * Where MCP clients read which authorization server issues tokens for the
 * MCP endpoint (RFC 9728), linked from the `WWW-Authenticate` of a 401.
 */
export const PROTECTED_RESOURCE_METADATA_URL = `${PUBLIC_URL}/.well-known/oauth-protected-resource${MCP_PATH}`;

export const PROTECTED_RESOURCE_METADATA = {
    resource: MCP_RESOURCE,
    resource_name: "Linlin",
    authorization_servers: [OIDC_ISSUER_URL],
    scopes_supported: ["openid", "offline_access"],
    bearer_methods_supported: ["header"],
};

export const WWW_AUTHENTICATE = `Bearer resource_metadata="${PROTECTED_RESOURCE_METADATA_URL}", scope="openid offline_access"`;
