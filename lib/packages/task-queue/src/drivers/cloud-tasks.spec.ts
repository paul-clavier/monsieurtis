import type { CryptoKey } from "jose";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import {
    afterEach,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from "vitest";
import { cloudTasksQueue } from "./cloud-tasks";

const now = new Date("2026-12-24T08:00:00Z");
const DAY = 24 * 60 * 60_000;
const target = "https://app.test";
const account = "tasks@p.iam.gserviceaccount.com";
const url = new URL(
    `cloudtasks://p/europe-west1/q?target=${target}&account=${account}`,
);
const queue = "projects/p/locations/europe-west1/queues/q";

describe("add", () => {
    const answer = vi.fn<() => Response>();
    const sent: Record<string, unknown>[] = [];
    beforeEach(() => {
        vi.useFakeTimers({ now, toFake: ["Date"] });
        sent.length = 0;
        answer.mockReset().mockImplementation(() => new Response("{}"));
        vi.stubGlobal("fetch", (to: string, init: RequestInit) => {
            if (to.startsWith("http://metadata"))
                return Promise.resolve(
                    Response.json({ access_token: "t", expires_in: 3600 }),
                );
            expect(to).toBe(
                `https://cloudtasks.googleapis.com/v2/${queue}/tasks`,
            );
            const { task } = JSON.parse(init.body as string) as {
                task: Record<string, unknown>;
            };
            sent.push(task);
            return Promise.resolve(answer());
        });
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });
    const addIn = (ms: number, body?: object) =>
        cloudTasksQueue(url).add({
            path: "/tasks/a",
            body,
            at: new Date(now.getTime() + ms),
        });

    it("calls the app back, signed by our account", async () => {
        await cloudTasksQueue(url).add({ path: "/tasks/a", body: { b: 1 } });
        expect(sent[0]).toMatchObject({
            httpRequest: {
                url: `${target}/tasks/a`,
                body: Buffer.from('{"b":1}').toString("base64"),
                oidcToken: { serviceAccountEmail: account, audience: target },
            },
        });
        expect(sent[0]).not.toHaveProperty("name");
        expect(sent[0]).not.toHaveProperty("scheduleTime");
    });

    it("names a task for later, so that it is there once", async () => {
        await addIn(DAY);
        await addIn(DAY);
        await addIn(DAY, { other: true });
        const [first, same, other] = sent.map(({ name }) => name as string);
        expect(first).toMatch(new RegExp(`^${queue}/tasks/[0-9a-f]{64}$`));
        expect(same).toBe(first);
        expect(other).not.toBe(first);
        answer.mockImplementation(() => new Response("", { status: 409 }));
        await expect(addIn(DAY)).resolves.toBeUndefined();
    });

    it("doesn't name one that is due: its name may have been used", async () => {
        await addIn(-DAY);
        expect(sent[0]).not.toHaveProperty("name");
        expect(sent[0]).not.toHaveProperty("scheduleTime");
    });

    it("goes a part of the way to a time that is too far", async () => {
        await addIn(300 * DAY);
        expect(sent[0]).not.toHaveProperty("name");
        expect(sent[0]!.scheduleTime).toBe(
            new Date(now.getTime() + 29 * DAY).toISOString(),
        );
    });

    it("says when the queue refuses", async () => {
        answer.mockImplementation(() => new Response("", { status: 403 }));
        await expect(addIn(DAY)).rejects.toThrow("403");
    });
});

describe("isCaller", () => {
    const claims = { email: account, email_verified: true };
    let mine: CryptoKey, other: CryptoKey;
    let keys: ReturnType<typeof createLocalJWKSet>;
    beforeAll(async () => {
        const pair = await generateKeyPair("RS256");
        mine = pair.privateKey;
        other = (await generateKeyPair("RS256")).privateKey;
        keys = createLocalJWKSet({ keys: [await exportJWK(pair.publicKey)] });
    });
    const check = async (
        key: CryptoKey,
        payload: object = claims,
        audience = target,
        issuer = "https://accounts.google.com",
    ) =>
        cloudTasksQueue(url, keys).isCaller(
            `Bearer ${await new SignJWT({ ...payload })
                .setProtectedHeader({ alg: "RS256" })
                .setAudience(audience)
                .setIssuer(issuer)
                .setExpirationTime("5m")
                .sign(key)}`,
        );

    it("lets the queue in", () => expect(check(mine)).resolves.toBe(true));

    it("refuses anyone else", async () => {
        const { isCaller } = cloudTasksQueue(url, keys);
        expect(await isCaller(undefined)).toBe(false);
        expect(await isCaller("Bearer nothing")).toBe(false);
        expect(await check(other)).toBe(false);
        expect(await check(mine, { ...claims, email: "a@b.c" })).toBe(false);
        expect(await check(mine, { email: account })).toBe(false);
        expect(await check(mine, claims, "https://other.test")).toBe(false);
        expect(await check(mine, claims, target, "https://evil.test")).toBe(
            false,
        );
    });
});
