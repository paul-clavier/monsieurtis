import { describe, expect, it } from "vitest";
import { answerTokenHook } from "./token-hook";

/** Keto with these tuples: `linlin#access@user:ana`. */
const keto = (...tuples: string[]) => ({
    readUrl: "http://keto",
    fetch: ((url: string) => {
        const q = new URL(url).searchParams;
        const tuple = `${q.get("object")}#${q.get("relation")}@${q.get("subject_id")}`;
        const allowed = tuples.includes(tuple);
        return Promise.resolve(
            Response.json({ allowed }, { status: allowed ? 200 : 403 }),
        );
    }) as typeof fetch,
});

const call = (
    client: ReturnType<typeof keto>,
    { secret = "s3cret", body }: { secret?: string; body?: unknown } = {},
) =>
    answerTokenHook(
        new Request("http://crocus/token-hook", {
            method: "POST",
            headers: { "x-hook-secret": secret },
            body: JSON.stringify(
                body ?? {
                    session: {
                        extra: { apps: { linlin: ["admin"] }, kept: 1 },
                        id_token: {
                            subject: "ana",
                            id_token_claims: { ext: { email: "ana@x.test" } },
                        },
                    },
                    request: { client_id: "linlin" },
                },
            ),
        }),
        { keto: client, secret: "s3cret" },
    );

describe("answerTokenHook", () => {
    it("adds the roles, and keeps the other claims", async () => {
        const response = await call(
            keto("linlin#access@user:ana", "linlin#admin@user:ana"),
        );
        expect(await response.json()).toEqual({
            session: {
                access_token: { apps: { linlin: ["admin"] }, kept: 1 },
                id_token: { email: "ana@x.test" },
            },
        });
    });

    it("takes back a role that was removed", async () => {
        const response = await call(keto("linlin#access@user:ana"));
        expect(await response.json()).toMatchObject({
            session: { access_token: { apps: { linlin: [] } } },
        });
    });

    it("refuses a user who lost access, even an admin", async () => {
        expect((await call(keto("linlin#admin@user:ana"))).status).toBe(403);
    });

    it("doesn't mix apps", async () => {
        const response = await call(
            keto("linlin#access@user:ana", "kuma#admin@user:ana"),
        );
        expect(await response.json()).toMatchObject({
            session: { access_token: { apps: { linlin: [] } } },
        });
    });

    it("opens the apps of the scopes, those the user has access to", async () => {
        const body = {
            session: { id_token: { subject: "ana" } },
            request: {
                client_id: "tis-cli",
                granted_scopes: [],
                requested_scopes: [
                    "openid",
                    "linlin:read",
                    "linlin:write",
                    "kuma:read",
                ],
            },
        };
        const response = await call(
            keto(
                "tis-cli#access@user:ana",
                "linlin#access@user:ana",
                "linlin#admin@user:ana",
                "kuma#admin@user:ana",
            ),
            { body },
        );
        expect(await response.json()).toMatchObject({
            session: {
                access_token: { apps: { "tis-cli": [], linlin: ["admin"] } },
            },
        });
    });

    it("answers nobody but Hydra", async () => {
        const all = keto("linlin#access@user:ana");
        expect((await call(all, { secret: "guess" })).status).toBe(404);
        expect((await call(all, { secret: "" })).status).toBe(404);
    });

    it("refuses what it doesn't understand", async () => {
        const response = await call(keto(), { body: { request: {} } });
        expect(response.status).toBe(400);
    });

    it("gives no token when Keto is down", async () => {
        const down = {
            readUrl: "http://keto",
            fetch: (() =>
                Promise.resolve(
                    new Response(null, { status: 500 }),
                )) as unknown as typeof fetch,
        };
        await expect(call(down)).rejects.toThrow("Keto check failed");
    });
});
