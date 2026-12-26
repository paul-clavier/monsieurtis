import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { answerOnceEmailsAreSent } from "./emails";

const kratos = { publicUrl: "http://public", adminUrl: "http://admin" };
const fast = { pollMs: 1, maxWaitMs: 30 };
const message = (status: string, secondsAgo = 0) => ({
    status,
    created_at: new Date(Date.now() - secondsAgo * 1000).toISOString(),
});

const publicApi = vi.fn<typeof fetch>();
const adminApi = vi.fn<() => Promise<Response>>();
/** What the admin API lists, call after call. The last one is repeated. */
const listed = (...lists: ReturnType<typeof message>[][]) => {
    let call = 0;
    adminApi.mockImplementation(async () =>
        Response.json(lists[Math.min(call++, lists.length - 1)]),
    );
};

const send = (init?: RequestInit) =>
    answerOnceEmailsAreSent(
        new Request("https://login/self-service/recovery?flow=1", init),
        kratos,
        fast,
    );

describe("answerOnceEmailsAreSent", () => {
    beforeEach(() => {
        vi.stubGlobal("fetch", (url: string, init?: RequestInit) =>
            url.startsWith(kratos.adminUrl) ? adminApi() : publicApi(url, init),
        );
        publicApi.mockImplementation(async () => new Response("done"));
        listed([]);
    });
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        vi.resetAllMocks();
    });

    it("gives the call to Kratos as it is", async () => {
        await send({
            method: "POST",
            body: "email=a",
            headers: { Cookie: "csrf_token_1=a", "X-Forwarded-Proto": "https" },
        });
        const [url, init] = publicApi.mock.calls[0]!;
        expect(url).toBe("http://public/self-service/recovery?flow=1");
        expect(init).toMatchObject({ method: "POST", redirect: "manual" });
        expect(new TextDecoder().decode(init!.body as ArrayBuffer)).toBe(
            "email=a",
        );
        const headers = new Headers(init!.headers);
        expect(headers.get("cookie")).toBe("csrf_token_1=a");
        expect(headers.get("x-forwarded-proto")).toBe("https");
    });

    it("gives back Kratos's answer, with all its cookies", async () => {
        const headers = new Headers({ Location: "https://login/" });
        headers.append("Set-Cookie", "a=1");
        headers.append("Set-Cookie", "b=2");
        publicApi.mockResolvedValue(
            new Response(null, { status: 303, headers }),
        );
        const answer = await send();
        expect(answer.status).toBe(303);
        expect(answer.headers.get("location")).toBe("https://login/");
        expect(answer.headers.getSetCookie()).toEqual(["a=1", "b=2"]);
    });

    it("answers at once when there is nothing to send", async () => {
        listed([message("sent"), message("abandoned")]);
        expect(await (await send()).text()).toBe("done");
        expect(adminApi).toHaveBeenCalledOnce();
    });

    it("waits until the message is sent", async () => {
        listed([message("queued")], [message("processing")], [message("sent")]);
        await send();
        expect(adminApi).toHaveBeenCalledTimes(3);
    });

    it("doesn't wait for an old message that can't be sent", async () => {
        listed([message("queued", 60)]);
        await send();
        expect(adminApi).toHaveBeenCalledOnce();
    });

    it("gives up after a while", async () => {
        const warn = vi.spyOn(console, "warn").mockReturnValue();
        listed([message("queued")]);
        expect(await (await send()).text()).toBe("done");
        expect(warn).toHaveBeenCalledOnce();
    });

    it("answers even if it can't tell", async () => {
        const error = vi.spyOn(console, "error").mockReturnValue();
        adminApi.mockRejectedValue(new Error("down"));
        expect(await (await send()).text()).toBe("done");
        expect(error).toHaveBeenCalledOnce();
    });
});
