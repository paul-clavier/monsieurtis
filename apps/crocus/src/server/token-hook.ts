import type { KetoCheckClient } from "@monsieurtis/ory";
import { canAccessApp, getAppRoles } from "@monsieurtis/ory";
import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";

const claims = z.record(z.string(), z.unknown()).nullish();

/** What Hydra sends before it issues a token. The rest isn't used. */
const hookRequest = z.object({
    session: z.object({
        /** Claims we gave to the access token before. */
        extra: claims,
        id_token: z.object({
            subject: z.string().min(1),
            /** Claims given at the consent: email, name. */
            id_token_claims: z.object({ ext: claims }).nullish(),
        }),
    }),
    request: z.object({
        client_id: z.string().min(1),
        /**
         * Not `granted_scopes`: it is empty at sign-in, and only right when a
         * token is renewed. The token says itself what was granted.
         */
        requested_scopes: z.array(z.string()).nullish(),
    }),
});

const digest = (value: string) => createHash("sha256").update(value).digest();

/** `linlin:read` is a permission of the app `linlin`. */
const appsOf = (clientId: string, scopes: readonly string[]) => [
    ...new Set([
        clientId,
        ...scopes.flatMap((scope) => /^([^:]+):./.exec(scope)?.[1] ?? []),
    ]),
];

/**
 * Answers Hydra's token hook: at sign-in, and each time a token is renewed.
 * 403 makes Hydra refuse the token. Any failure does too.
 */
export const answerTokenHook = async (
    request: Request,
    { keto, secret }: { keto: KetoCheckClient; secret: string },
): Promise<Response> => {
    const sent = request.headers.get("x-hook-secret") ?? "";
    if (!timingSafeEqual(digest(sent), digest(secret))) {
        return new Response(null, { status: 404 });
    }
    const body = hookRequest.safeParse(await request.json().catch(() => null));
    if (!body.success) return new Response(null, { status: 400 });

    const { session } = body.data;
    const userId = session.id_token.subject;
    const appId = body.data.request.client_id;
    if (!(await canAccessApp(keto, userId, appId))) {
        return new Response(null, { status: 403 });
    }
    // A client can ask for several apps: only those the user has get in.
    const apps = await Promise.all(
        appsOf(appId, body.data.request.requested_scopes ?? []).map(
            async (app) =>
                app === appId || (await canAccessApp(keto, userId, app))
                    ? [[app, await getAppRoles(keto, userId, app)] as const]
                    : [],
        ),
    );
    // What we answer replaces the claims there were: send them all back.
    return Response.json({
        session: {
            access_token: {
                ...session.extra,
                apps: Object.fromEntries(apps.flat()),
            },
            id_token: { ...session.id_token.id_token_claims?.ext },
        },
    });
};
