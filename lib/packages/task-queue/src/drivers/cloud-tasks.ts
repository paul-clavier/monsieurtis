import type { JWTVerifyGetKey } from "jose";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { createHash } from "node:crypto";
import type { Task, TaskQueue } from "../task-queue";

const TOKEN_URL =
    "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token";
const TIMEOUT_MS = 10_000;
/** Cloud Tasks refuses more than 30 days. */
const MAX_AHEAD_MS = 29 * 24 * 60 * 60_000;
/** A task never comes early, but clocks differ a little. */
const MARGIN_MS = 1000;
/** A name can't be used again for hours, even once the task ran. */
const NAMED_AFTER_MS = 60_000;

const googleKeys = createRemoteJWKSet(
    new URL("https://www.googleapis.com/oauth2/v3/certs"),
);

/** Through the REST API: Google's library is slow to load, at every start. */
export const cloudTasksQueue = (
    url: URL,
    keys: JWTVerifyGetKey = googleKeys,
): TaskQueue => {
    const [, region, name] = url.pathname.split("/");
    const target = url.searchParams.get("target");
    const account = url.searchParams.get("account");
    if (!url.host || !region || !name || !target || !account)
        throw new Error("The cloudtasks:// URL is incomplete");
    const queue = `projects/${url.host}/locations/${region}/queues/${name}`;

    let accessToken: { value: string; expiresAt: number } | null = null;
    const getAccessToken = async () => {
        if (accessToken && accessToken.expiresAt > Date.now())
            return accessToken.value;
        const response = await fetch(TOKEN_URL, {
            headers: { "Metadata-Flavor": "Google" },
            signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (!response.ok)
            throw new Error(`No access token: ${response.status}`);
        const token = (await response.json()) as {
            access_token: string;
            expires_in: number;
        };
        accessToken = {
            value: token.access_token,
            expiresAt: Date.now() + (token.expires_in - 60) * 1000,
        };
        return accessToken.value;
    };

    /** Asked twice for the same time, it makes one task. */
    const nameOf = ({ path, body, at }: Task) => {
        const ahead = (at?.getTime() ?? 0) - Date.now();
        if (ahead < NAMED_AFTER_MS || ahead > MAX_AHEAD_MS) return null;
        const hash = createHash("sha256")
            .update(JSON.stringify([path, body ?? {}, at]))
            .digest("hex");
        return `${queue}/tasks/${hash}`;
    };

    return {
        add: async (task) => {
            const taskName = nameOf(task);
            const time = Math.min(
                (task.at?.getTime() ?? 0) + MARGIN_MS,
                Date.now() + MAX_AHEAD_MS,
            );
            const response = await fetch(
                `https://cloudtasks.googleapis.com/v2/${queue}/tasks`,
                {
                    method: "POST",
                    headers: {
                        Authorization: `Bearer ${await getAccessToken()}`,
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        task: {
                            ...(taskName && { name: taskName }),
                            ...(time > Date.now() && {
                                scheduleTime: new Date(time).toISOString(),
                            }),
                            // How long the app may take to answer.
                            dispatchDeadline: "900s",
                            httpRequest: {
                                httpMethod: "POST",
                                url: `${target}${task.path}`,
                                headers: { "Content-Type": "application/json" },
                                body: Buffer.from(
                                    JSON.stringify(task.body ?? {}),
                                ).toString("base64"),
                                oidcToken: {
                                    serviceAccountEmail: account,
                                    audience: target,
                                },
                            },
                        },
                    }),
                    signal: AbortSignal.timeout(TIMEOUT_MS),
                },
            );
            await response.body?.cancel();
            // It is there already.
            if (taskName && response.status === 409) return;
            // Not what Google says: it could repeat the task's body.
            if (!response.ok)
                throw new Error(`Cloud Tasks answered ${response.status}`);
        },
        isCaller: async (authorization) => {
            const [, token] = /^Bearer (.+)$/.exec(authorization ?? "") ?? [];
            if (!token) return false;
            try {
                const { payload } = await jwtVerify(token, keys, {
                    issuer: "https://accounts.google.com",
                    audience: target,
                });
                return (
                    payload.email === account && payload.email_verified === true
                );
            } catch {
                return false;
            }
        },
        close: () => undefined,
    };
};
