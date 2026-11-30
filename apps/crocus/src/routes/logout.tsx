import {
    acceptLogoutRequest,
    getLogoutRequest,
    getLogoutUrl,
} from "@monsieurtis/ory";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { hydraAdmin, kratosPublic, oryConfig } from "../server/ory";
import { getCookieHeader } from "../server/request";

const logoutSearch = z.object({
    logout_challenge: z.string().min(1).optional(),
    /** Set on the way back from Kratos so a sticky session can't loop us. */
    kratos: z.literal("done").optional(),
});

/**
 * /logout serves two callers:
 *
 * A. Hydra, with `?logout_challenge=…`: an OAuth client sent the browser to
 *    `{issuer}/oauth2/sessions/logout` (RP-initiated logout). We end the SSO
 *    session entirely:
 *      1. check the challenge is live (fail before touching any session)
 *      2. if a Kratos session exists, bounce through the Kratos browser logout
 *         with `return_to` pointing back here. Kratos only accepts return URLs
 *         on the login host, so it can't send the browser straight to Hydra.
 *      3. accept the logout at Hydra (ends the Hydra login session) and follow
 *         its `redirect_to`, which lands on the client's
 *         `post_logout_redirect_uri`.
 *
 * B. A person, with no challenge: resolve the one-shot Kratos logout URL and
 *    go through it. Kratos then redirects to `/`, which lands on /login with
 *    the session gone. With no active session, go straight to /login.
 */
const handleLogout = createServerFn({ method: "GET" })
    .inputValidator((d: unknown) => logoutSearch.parse(d))
    .handler(async ({ data }) => {
        const cookieHeader = getCookieHeader();

        if (data.logout_challenge) {
            await getLogoutRequest(hydraAdmin, data.logout_challenge);

            if (data.kratos !== "done") {
                const returnTo = `${oryConfig.publicAuthOrigin}/logout?${new URLSearchParams(
                    { logout_challenge: data.logout_challenge, kratos: "done" },
                )}`;
                const kratosLogoutUrl = await getLogoutUrl(
                    kratosPublic,
                    cookieHeader,
                    returnTo,
                );
                if (kratosLogoutUrl) throw redirect({ href: kratosLogoutUrl });
            }

            const accept = await acceptLogoutRequest(
                hydraAdmin,
                data.logout_challenge,
            );
            throw redirect({ href: accept.redirect_to });
        }

        const logoutUrl = await getLogoutUrl(kratosPublic, cookieHeader).catch(
            () => null,
        );

        if (logoutUrl) throw redirect({ href: logoutUrl });
        throw redirect({ to: "/login", search: {} });
    });

export const Route = createFileRoute("/logout")({
    validateSearch: logoutSearch,
    loader: ({ location }) => handleLogout({ data: location.search }),
});
