import { OIDC_CLIENT_ID, OIDC_ISSUER_URL } from "@/app.constants";
import { isUuid } from "@/domain/session-copy/session-copy.entity";
import {
    createAccessTokenVerifier,
    InvalidAccessTokenError,
} from "@monsieurtis/ory";
import type { CanActivate, ExecutionContext } from "@nestjs/common";
import {
    createParamDecorator,
    Injectable,
    UnauthorizedException,
} from "@nestjs/common";
import type { Request } from "express";

type UserRequest = Request & { userId?: string };

/** Who `UserGuard` let in. */
export const UserId = createParamDecorator(
    (_: unknown, context: ExecutionContext) =>
        context.switchToHttp().getRequest<UserRequest>().userId,
);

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
        const request = context.switchToHttp().getRequest<UserRequest>();
        const [scheme, token] = (request.headers.authorization ?? "").split(
            " ",
        );
        if (scheme?.toLowerCase() !== "bearer" || !token)
            throw new UnauthorizedException();
        try {
            const { sub } = await this.verify(token);
            if (!isUuid(sub)) throw new UnauthorizedException();
            request.userId = sub;
            return true;
        } catch (error) {
            if (error instanceof InvalidAccessTokenError)
                throw new UnauthorizedException();
            throw error;
        }
    }
}
