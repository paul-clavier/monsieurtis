import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OidcClient } from "./oidc-client";

const jwt = (claims: object) => `h.${btoa(JSON.stringify(claims))}.s`;
const KEY = "oidc:app:tokens";

const store = new Map<string, string>();
const save = (claims: object, expiresAt = Date.now() + 3_600_000) =>
    store.set(
        KEY,
        JSON.stringify({
            accessToken: jwt({ sub: "ana", ...claims }),
            refreshToken: "r1",
            idToken: null,
            expiresAt,
        }),
    );
const create = () =>
    new OidcClient({
        issuerUrl: "https://oauth.test",
        clientId: "app",
        redirectUri: "https://app.test/cb",
        scope: "openid app:read",
    });

beforeEach(() => {
    store.clear();
    vi.stubGlobal("window", { addEventListener: () => undefined });
    vi.stubGlobal("navigator", {});
    vi.stubGlobal("localStorage", {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => store.set(key, value),
        removeItem: (key: string) => store.delete(key),
    });
});
afterEach(() => vi.unstubAllGlobals());

describe("OidcClient", () => {
    it("drops a session from before the app asked for a scope", () => {
        save({ scp: ["openid"] });
        expect(create().isAuthenticated()).toBe(false);
    });

    it("keeps a session that has every scope, and reads the roles", () => {
        save({
            scp: ["openid", "app:read"],
            ext: { apps: { app: ["admin"] } },
        });
        expect(create().getUser()).toMatchObject({
            sub: "ana",
            roles: ["admin"],
        });
    });

    it("has no role when the token says nothing", () => {
        save({ scp: ["openid", "app:read"] });
        expect(create().getUser()?.roles).toEqual([]);
    });

    it.each([
        [403, false],
        [400, false],
        [500, true],
        [503, true],
    ])(
        "when a renewal answers %i, stays signed in: %s",
        async (status, kept) => {
            save({ scp: ["openid", "app:read"] }, Date.now() - 1);
            vi.stubGlobal("fetch", () =>
                Promise.resolve(Response.json({ error: "x" }, { status })),
            );
            const client = create();
            expect(await client.getAccessToken()).toBeNull();
            expect(client.isAuthenticated()).toBe(kept);
        },
    );
});
