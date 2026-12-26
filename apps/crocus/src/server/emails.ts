import { z } from "zod";

/** Kratos tries a message again for a while: only wait for the ones just written. */
const RECENT_MS = 30_000;
const POLL_MS = 200;
const MAX_WAIT_MS = 8_000;

/** About one connection, so not for the next one. */
const CONNECTION_HEADERS = [
    "connection",
    "content-length",
    "transfer-encoding",
];

const messages = z.array(
    z.object({ status: z.string(), created_at: z.coerce.date() }),
);

const isWaiting = async (adminUrl: string): Promise<boolean> => {
    const response = await fetch(
        `${adminUrl}/admin/courier/messages?page_size=20`,
        { signal: AbortSignal.timeout(2_000) },
    );
    if (!response.ok) throw new Error(`Kratos answered ${response.status}`);
    const since = Date.now() - RECENT_MS;
    return messages
        .parse(await response.json())
        .some(
            ({ status, created_at }) =>
                (status === "queued" || status === "processing") &&
                created_at.getTime() > since,
        );
};

const waitForEmails = async (
    adminUrl: string,
    { pollMs, maxWaitMs }: { pollMs: number; maxWaitMs: number },
): Promise<void> => {
    const end = Date.now() + maxWaitMs;
    while (await isWaiting(adminUrl)) {
        if (Date.now() >= end) {
            console.warn("An email is still not sent: it will be later");
            return;
        }
        await new Promise((resolve) => setTimeout(resolve, pollMs));
    }
};

/**
 * Gives a call to Kratos, and its answer once the emails it wrote are sent, or
 * after a few seconds.
 *
 * Kratos sends them after it answered, when the platform may have paused us until
 * the next call. Not being able to tell is no reason to fail: the visitor's own
 * call went well.
 */
export const answerOnceEmailsAreSent = async (
    request: Request,
    { publicUrl, adminUrl }: { publicUrl: string; adminUrl: string },
    timing = { pollMs: POLL_MS, maxWaitMs: MAX_WAIT_MS },
): Promise<Response> => {
    const { pathname, search } = new URL(request.url);
    const headers = new Headers(request.headers);
    CONNECTION_HEADERS.forEach((name) => headers.delete(name));
    // An answer that is compressed would be changed on its way.
    headers.set("accept-encoding", "identity");

    const answer = await fetch(`${publicUrl}${pathname}${search}`, {
        method: request.method,
        headers,
        body:
            request.method === "GET" ? undefined : await request.arrayBuffer(),
        redirect: "manual",
    });
    // Read now: the connection may not outlive the wait.
    const body = await answer.arrayBuffer();
    await waitForEmails(adminUrl, timing).catch((error: unknown) =>
        console.error("Can't tell whether the emails are sent", error),
    );

    const answerHeaders = new Headers(answer.headers);
    CONNECTION_HEADERS.forEach((name) => answerHeaders.delete(name));
    const empty = answer.status === 204 || answer.status === 304;
    return new Response(empty ? null : body, {
        status: answer.status,
        headers: answerHeaders,
    });
};
