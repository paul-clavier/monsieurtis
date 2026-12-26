import { OIDC_CLIENT_ID, OIDC_ISSUER_URL } from "@/app.constants";
import {
    createAccessTokenVerifier,
    InvalidAccessTokenError,
} from "@monsieurtis/ory";
import type { CanActivate, ExecutionContext } from "@nestjs/common";
import { Injectable, UnauthorizedException } from "@nestjs/common";
import type { Request } from "express";

/**
 * Lets in someone signed in to Kuma. Not for the whole gateway: the calls of
 * webhooks have an `Authorization` of their own.
 */
@Injectable()
export class UserGuard implements CanActivate {
    private readonly verify = createAccessTokenVerifier({
        issuerUrl: OIDC_ISSUER_URL,
        clientId: OIDC_CLIENT_ID,
    });

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const { headers } = context.switchToHttp().getRequest<Request>();
        const [scheme, token] = (headers.authorization ?? "").split(" ");
        if (scheme?.toLowerCase() !== "bearer" || !token)
            throw new UnauthorizedException();
        try {
            await this.verify(token);
            return true;
        } catch (error) {
            if (error instanceof InvalidAccessTokenError)
                throw new UnauthorizedException();
            throw error;
        }
    }
}
