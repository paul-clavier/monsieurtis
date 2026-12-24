/**
 * Kuma's server: the sessions that run in sandboxes, and what they need of
 * Kuma. One user's, who holds its access key. It answers that user's app, the
 * sandboxes it started, webhooks and its clock; anything else gets a 404.
 */
import type { ApiMethod, PushMessage } from "#shared/api";
import type { RemoteSetup } from "#shared/remote";
import { BRIDGE_URL, SANDBOX } from "#shared/sandbox-protocol";
import type { Topic } from "#shared/types";
import { GATEWAY_URL, serverToken } from "#shared/webhook";
import {
    createCipheriv,
    createDecipheriv,
    createHash,
    randomBytes,
    timingSafeEqual,
} from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { createServer } from "node:http";
import { basename, join } from "node:path";
import type { WebSocket } from "ws";
import { WebSocketServer } from "ws";
import { createApi } from "../main/app-api";
import { readBody } from "../main/bridge";
import { createCore } from "../main/core";
import { createFolders, paths } from "../main/paths";
import type { Cipher } from "../main/store";
import { Clock } from "./clock";
import { httpMachines } from "./machines";
import { Sandboxes } from "./sandboxes";

const CLOCK = "clock";
const MAX_BODY = 10 * 1024 * 1024;
/** Sandboxes are paid for by the second. */
const KEEP_WARM_MS = 60_000;
/** Then a session waits for the user without its sandbox. */
const PARK_MS = 10 * 60_000;

/** What the user's app may ask. Files and programs of a computer aren't here. */
const OPEN = new Set<string>([
    "getState",
    "listModels",
    "listSessions",
    "createSession",
    "updateSession",
    "deleteSession",
    "openSession",
    "sendMessage",
    "stopSession",
    "answerApproval",
    "search",
    "listProfiles",
    "listMemories",
    "deleteMemory",
    "listConnectors",
    "removeConnector",
    "listSkills",
    "listArtefacts",
    "renameArtefact",
    "deleteArtefact",
    "getArtefactState",
    "setArtefactState",
    "listTriggers",
    "saveTrigger",
    "deleteTrigger",
    "runTrigger",
] satisfies ApiMethod[]);

const need = (name: string): string => {
    const value = process.env[name];
    if (!value) throw new Error(`${name} is missing`);
    // No program started from here gets it.
    delete process.env[name];
    return value;
};

/** AES-256-GCM, with a key that is kept apart from the data. */
export const createCipher = (key: Buffer): Cipher => {
    if (key.length !== 32) throw new Error("KUMA_DATA_KEY isn't 32 bytes");
    return {
        encrypt: (text) => {
            const iv = randomBytes(12);
            const cipher = createCipheriv("aes-256-gcm", key, iv);
            const data = Buffer.concat([
                cipher.update(text, "utf8"),
                cipher.final(),
            ]);
            return Buffer.concat([iv, cipher.getAuthTag(), data]);
        },
        decrypt: (data) => {
            const decipher = createDecipheriv(
                "aes-256-gcm",
                key,
                data.subarray(0, 12),
            );
            decipher.setAuthTag(data.subarray(12, 28));
            return Buffer.concat([
                decipher.update(data.subarray(28)),
                decipher.final(),
            ]).toString("utf8");
        },
    };
};

const bearer = (request: IncomingMessage) =>
    /^Bearer (.+)$/.exec(request.headers.authorization ?? "")?.[1];

const main = async () => {
    const publicUrl = need("KUMA_PUBLIC_URL").replace(/\/$/, "");
    const cipher = createCipher(Buffer.from(need("KUMA_DATA_KEY"), "base64"));
    /** The access key itself is only in the user's app. */
    const accessHash = Buffer.from(need("KUMA_ACCESS_HASH"), "hex");
    const machines = httpMachines(need("KUMA_MACHINES_URL"));
    const openrouter = process.env.KUMA_OPENROUTER_URL;

    const isUser = (request: IncomingMessage) => {
        const hash = createHash("sha256")
            .update(bearer(request) ?? "")
            .digest();
        return hash.length === accessHash.length
            ? timingSafeEqual(hash, accessHash)
            : false;
    };

    createFolders();
    const windows = new Set<WebSocket>();
    const push = (message: PushMessage) => {
        const text = JSON.stringify(message);
        for (const window of windows) window.send(text);
    };
    const notHere = () =>
        Promise.reject(new Error("Do this in the app on your computer"));

    const changed = (...topics: Topic[]) => {
        push({ type: "changed", topics });
        if (topics.includes("triggers")) clock?.update();
    };
    let clock: Clock | null = null;

    let sandboxes!: Sandboxes;
    const core = await createCore({
        cipher,
        urls: {
            openrouter: openrouter ?? "https://openrouter.ai",
            chatgpt: {
                auth: "https://auth.openai.com",
                api: "https://api.openai.com/v1",
            },
        },
        sandboxes: true,
        mockKeychain: false,
        openExternal: notHere,
        changed,
        onEvent: (sessionId, event) =>
            push({ type: "conversation", sessionId, event }),
        onAttention: () => undefined,
        keepWarmMs: KEEP_WARM_MS,
        parkMs: Number(process.env.KUMA_PARK_MS ?? PARK_MS),
        webhooks: publicUrl,
        place: ({ bridgeUrl, piFiles }) => {
            sandboxes = new Sandboxes({
                machines,
                url: `${publicUrl.replace(/^http/, "ws")}/sandbox`,
                bridge: bridgeUrl,
                sessions: paths.sessions,
            });
            return {
                pi: SANDBOX.pi,
                sessions: SANDBOX.sessions,
                extension: SANDBOX.extension,
                bridgeUrl: () => BRIDGE_URL,
                folder: () => SANDBOX.work,
                env: () => ({}),
                sessionFile: (file) => join(paths.sessions, basename(file)),
                launch: (session, { args, env, token }, handlers) =>
                    sandboxes.launch(
                        session,
                        { args, env, token, files: piFiles(BRIDGE_URL) },
                        handlers,
                    ),
                ended: (id) => sandboxes.ended(id),
                remove: (id) =>
                    void sandboxes
                        .ended(id)
                        .then(() => machines.forget(id))
                        .catch(() => undefined),
            };
        },
    });

    /** What the clock shows to be let in, and only opens `/clock`. */
    const clockSecret =
        core.store.secret(CLOCK) ?? randomBytes(24).toString("base64url");
    core.store.setSecret(CLOCK, clockSecret);
    const clockToken = serverToken(publicUrl, clockSecret);
    if (clockToken)
        clock = new Clock(
            `${GATEWAY_URL}/routines/${clockToken}`,
            () =>
                core.store
                    .triggers()
                    .flatMap(({ id, cron, timeZone, enabled }) =>
                        enabled && cron
                            ? [{ id, cron, timeZone: timeZone ?? "UTC" }]
                            : [],
                    ),
            () => changed("state"),
        );

    const api = createApi({
        ...core,
        clockError: () => clock?.error ?? null,
        noAuth: true,
        auth: {
            user: () => null,
            error: null,
            signIn: notHere,
            signOut: notHere,
        },
        desktop: { pick: notHere, openExternal: notHere, trash: notHere },
        changed,
    });

    const json = (response: ServerResponse, status: number, body: unknown) => {
        response.writeHead(status, { "Content-Type": "application/json" });
        response.end(JSON.stringify(body ?? null));
    };
    const answer = async (
        request: IncomingMessage,
        response: ServerResponse,
    ) => {
        const { pathname } = new URL(request.url ?? "/", publicUrl);
        if (/^\/(web)?hooks\//.test(pathname))
            return core.triggers.answer(request, response);
        const [, secret, routine] =
            /^\/clock\/([\w-]+)(?:\/([\w-]+))?$/.exec(pathname) ?? [];
        if (secret === clockSecret) {
            // Asked back by the gateway, to know that a call came from here.
            if (!routine) return void response.writeHead(204).end();
            const delivery = request.headers["x-kuma-delivery"];
            const known =
                request.method === "POST" &&
                core.triggers.due(
                    routine,
                    typeof delivery === "string" ? delivery : null,
                );
            return known
                ? json(response, 202, null)
                : json(response, 404, { error: "Not found" });
        }
        if (!isUser(request) || request.method !== "POST")
            return json(response, 404, { error: "Not found" });

        if (pathname === "/setup") {
            const setup = JSON.parse(
                (await readBody(request, MAX_BODY)).toString(),
            ) as RemoteSetup;
            if (core.accounts.openrouter.key() !== setup.openrouterKey)
                core.accounts.openrouter.adopt(setup.openrouterKey);
            core.store.setSetting("model", setup.model);
            core.store.mirror(setup);
            core.skills.mirror(setup.skills);
            changed("profiles", "skills", "groups");
            return json(response, 200, null);
        }
        if (pathname === "/artefact") {
            const id = JSON.parse(
                (await readBody(request, 1024)).toString(),
            ) as string;
            return json(response, 200, core.store.artefact(id)?.html);
        }
        const method = /^\/api\/(\w+)$/.exec(pathname)?.[1];
        if (!method || !OPEN.has(method))
            return json(response, 404, { error: "Not found" });
        const args = JSON.parse(
            (await readBody(request, MAX_BODY)).toString() || "[]",
        ) as unknown[];
        if (method === "createSession" || method === "saveTrigger") {
            // A folder of the user's computer means nothing here.
            const [input] = args as { folder?: unknown }[];
            if (input) input.folder = null;
        }
        const call = api[method as ApiMethod] as (...a: unknown[]) => unknown;
        json(response, 200, await call(...args));
    };

    const server = createServer((request, response) => {
        answer(request, response).catch((error: Error) => {
            if (response.headersSent) response.destroy();
            else json(response, 400, { error: error.message });
        });
    });
    const sockets = new WebSocketServer({
        noServer: true,
        maxPayload: 100 * 1024 * 1024,
    });
    server.on("upgrade", (request, socket, head) => {
        const { pathname } = new URL(request.url ?? "/", publicUrl);
        const forWindow = pathname === "/events" && isUser(request);
        const pass = pathname === "/sandbox" ? bearer(request) : undefined;
        if (!forWindow && !sandboxes.expects(pass))
            return void socket.end("HTTP/1.1 404 Not Found\r\n\r\n");
        sockets.handleUpgrade(request, socket, head, (connected) => {
            if (!forWindow) {
                if (!sandboxes.connect(pass, connected)) connected.close();
                return;
            }
            windows.add(connected);
            connected.on("error", () => undefined);
            connected.on("close", () => windows.delete(connected));
        });
    });

    // What was running when the server stopped isn't any more.
    core.hub.mcp.connectAll();
    server.listen(Number(process.env.PORT ?? 8000), "0.0.0.0", () => {
        if (clock) clock.update();
        // Not at Modal (a test): it is always up, and its own clock.
        else core.triggers.watch();
    });

    process.on("SIGTERM", () => {
        core.triggers.close();
        core.sessions.closeAll();
        // The sandboxes hand over the end of their conversations.
        setTimeout(() => {
            core.store.close();
            process.exit();
        }, 4000);
    });
};

void main();
