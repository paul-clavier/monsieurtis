import type { Viewer } from "@/domain/auth/viewer";
import type { AuthenticatedRequest } from "@monsieurtis/ory-nest";
import { createParamDecorator, ExecutionContext } from "@nestjs/common";

/**
 * The domain {@link Viewer} of the request: the `sub` of the access token the
 * global `OidcAuthGuard` validated, or `null` for an anonymous request.
 */
export const CurrentViewer = createParamDecorator(
    (_data: unknown, context: ExecutionContext): Viewer => {
        const user = context
            .switchToHttp()
            .getRequest<AuthenticatedRequest>().user;
        return user ? { userId: user.sub } : null;
    },
);
