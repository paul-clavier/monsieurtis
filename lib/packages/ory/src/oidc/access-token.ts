import { createRemoteJWKSet, errors, jwtVerify, type JWTPayload } from "jose";

/**
 * Offline validation of Hydra-issued JWT access tokens.
 *
 * Hydra runs with `strategies.access_token: jwt`, so every access token is a
 * JWT signed with a key published at `{issuer}/.well-known/jwks.json`. A
 * resource server (an app's API) validates tokens locally: signature against
 * the JWKS (fetched once, cached, refreshed on unknown `kid`), `iss`, `exp`
 * and `nbf`. No round-trip to Hydra per request.
 *
 * `clientId` pins the token to the API's OAuth client(s). Hydra stamps
 * `client_id` on every access token, so a token obtained by another app (e.g.
 * harley) is rejected here even though it was signed by the same issuer.
 */
export interface AccessTokenVerifierOptions {
    /** OIDC issuer, e.g. `https://oauth.monsieurtis.com`. No trailing slash. */
    issuerUrl: string;
    /**
     * The OAuth client(s) the tokens must have been issued to, e.g. `linlin`,
     * or several for an API that more than one client calls.
     */
    clientId: string | readonly string[];
    /** Allowed clock skew in seconds. Defaults to 30. */
    clockToleranceSeconds?: number;
}

/** The authenticated principal behind a valid access token. */
export interface AccessTokenPrincipal {
    /** Kratos identity ID (Hydra `subject_identifiers: public`). */
    sub: string;
    clientId: string;
    /** What the user let the client do. */
    scopes: string[];
    /**
     * The apps this token opens, with what the user is in each:
     * `{ linlin: ["admin"] }`. One client can cover several apps (the `tis`
     * CLI). Crocus reads it from Keto each time a token is issued, so it is an
     * hour old at most.
     */
    apps: ReadonlyMap<string, readonly string[]>;
}

export class InvalidAccessTokenError extends Error {
    constructor(reason: string) {
        super(`Invalid access token: ${reason}`);
        this.name = "InvalidAccessTokenError";
    }
}

interface HydraAccessTokenClaims extends JWTPayload {
    client_id?: unknown;
    scp?: unknown;
    /** What Crocus adds to the token: see its `/token-hook`. */
    ext?: { apps?: unknown };
}

const strings = (value: unknown): string[] =>
    Array.isArray(value)
        ? value.filter((item): item is string => typeof item === "string")
        : [];

/** A map, so that an app called `constructor` isn't there by accident. */
export const readApps = (
    ext: { apps?: unknown } | undefined,
): Map<string, string[]> =>
    new Map(
        Object.entries((ext?.apps ?? {}) as Record<string, unknown>).map(
            ([app, roles]) => [app, strings(roles)],
        ),
    );

export type AccessTokenVerifier = (
    token: string,
) => Promise<AccessTokenPrincipal>;

export const createAccessTokenVerifier = (
    options: AccessTokenVerifierOptions,
): AccessTokenVerifier => {
    const issuer = options.issuerUrl.replace(/\/+$/, "");
    const clientIds: readonly string[] =
        typeof options.clientId === "string"
            ? [options.clientId]
            : options.clientId;
    const jwks = createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks.json`));

    return async (token) => {
        let payload: HydraAccessTokenClaims;
        try {
            ({ payload } = await jwtVerify<HydraAccessTokenClaims>(
                token,
                jwks,
                {
                    issuer,
                    // Hydra signs with RS256 by default; never accept `none`
                    // or symmetric algorithms on a public JWKS.
                    algorithms: ["RS256", "ES256", "EdDSA"],
                    clockTolerance: options.clockToleranceSeconds ?? 30,
                    requiredClaims: ["sub", "exp"],
                },
            ));
        } catch (error) {
            if (error instanceof errors.JOSEError) {
                throw new InvalidAccessTokenError(error.code);
            }
            throw error;
        }

        if (
            typeof payload.client_id !== "string" ||
            !clientIds.includes(payload.client_id)
        ) {
            throw new InvalidAccessTokenError("issued to another client");
        }
        if (typeof payload.sub !== "string" || payload.sub.length === 0) {
            throw new InvalidAccessTokenError("missing subject");
        }

        return {
            sub: payload.sub,
            clientId: payload.client_id,
            scopes: strings(payload.scp),
            apps: readApps(payload.ext),
        };
    };
};
