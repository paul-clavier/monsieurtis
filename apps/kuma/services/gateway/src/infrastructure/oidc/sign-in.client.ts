import { OIDC_CLIENT_ID, OIDC_ISSUER_URL, PUBLIC_URL } from "@/app.constants";
import { SignInRefusedError } from "@/domain/release/release.error";
import type { SignInClient } from "@/domain/release/sign-in.client";
import {
    createAccessTokenVerifier,
    InvalidAccessTokenError,
} from "@monsieurtis/ory";
import { Injectable } from "@nestjs/common";
import { createHash, randomBytes } from "node:crypto";

/** Registered for the client in `infra/identity/variables.tf`. */
const REDIRECT_URI = `${PUBLIC_URL}/download/callback`;

const random = () => randomBytes(32).toString("base64url");

/**
 * MonsieurTis SSO, as Kuma's own client. It only gives a token to people who
 * have access to Kuma: the others stay on its "no access" page.
 */
@Injectable()
export class OidcSignInClient implements SignInClient {
    private readonly verify = createAccessTokenVerifier({
        issuerUrl: OIDC_ISSUER_URL,
        clientId: OIDC_CLIENT_ID,
    });

    start() {
        const state = random();
        const verifier = random();
        const params = new URLSearchParams({
            response_type: "code",
            client_id: OIDC_CLIENT_ID,
            redirect_uri: REDIRECT_URI,
            scope: "openid",
            state,
            code_challenge: createHash("sha256")
                .update(verifier)
                .digest("base64url"),
            code_challenge_method: "S256",
        });
        return {
            url: `${OIDC_ISSUER_URL}/oauth2/auth?${params.toString()}`,
            pending: { state, verifier },
        };
    }

    async finish(code: string, verifier: string): Promise<void> {
        const response = await fetch(`${OIDC_ISSUER_URL}/oauth2/token`, {
            method: "POST",
            body: new URLSearchParams({
                grant_type: "authorization_code",
                client_id: OIDC_CLIENT_ID,
                redirect_uri: REDIRECT_URI,
                code,
                code_verifier: verifier,
            }),
            signal: AbortSignal.timeout(20_000),
        });
        if (!response.ok) throw new SignInRefusedError();
        const { access_token } = (await response.json()) as {
            access_token?: string;
        };
        try {
            await this.verify(access_token ?? "");
        } catch (error) {
            if (error instanceof InvalidAccessTokenError)
                throw new SignInRefusedError();
            throw error;
        }
    }
}
