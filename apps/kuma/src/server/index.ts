/**
 * Kuma's server: the sessions that run in sandboxes, and what they need of
 * Kuma. One user's, who holds its access key. It answers that user's app, the
 * sandboxes it started, webhooks and its clock; anything else gets a 404.
 */
import type { ApiMethod, PushMessage } from "#shared/api";
import { providerOf } from "#shared/models";
import type { RemoteSetup } from "#shared/remote";
import { BRIDGE_URL, SANDBOX } from "#shared/sandbox-protocol";
import type { Topic, Workspace } from "#shared/types";
import { GATEWAY_URL, serverToken } from "#shared/webhook";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { createServer } from "node:http";
import { basename, join } from "node:path";
import type { WebSocket } from "ws";
import { WebSocketServer } from "ws";
import { createApi } from "../main/app-api";
import { attachmentNames, readAttachments } from "../main/attachments";
import { readBody } from "../main/bridge";
import { createCipher } from "../main/cipher";
import { createCore } from "../main/core";
import { GEMINI_URL } from "../main/gemini-account";
import { GROQ_URL } from "../main/groq-account";
import { createFolders, paths } from "../main/paths";
import type { StoredSession } from "../main/store";
import { Clock } from "./clock";
import { httpMachines } from "./machines";
import { isSessionFile, Sandboxes } from "./sandboxes";

const CLOCK = "clock";
/** The hash of the last ChatGPT sign-in the user's app handed over. */
const TAKEN = "chatgpt-taken";
/** Files that come with a message, in base64. */
const MAX_BODY = 40 * 1024 * 1024;
/** What a window is behind by, before it misses some of a terminal. */
const MAX_UNSENT = 8 * 1024 * 1024;
/** Nobody reads at the other end. */
const MAX_LOST = 100 * 1024 * 1024;
const ALIVE_MS = 20_000;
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
    "answerQuestion",
    "readWorkspace",
    "readDiff",
    "readSessionFile",
    "openSideChat",
    "clearSideChat",
    "openTerminal",
    "writeTerminal",
    "resizeTerminal",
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
    "readArtefact",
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

const bearer = (request: IncomingMessage) =>
    /^Bearer (.+)$/.exec(request.headers.authorization ?? "")?.[1];

const main = async () => {
    const publicUrl = need("KUMA_PUBLIC_URL").replace(/\/$/, "");
    const cipher = createCipher(Buffer.from(need("KUMA_DATA_KEY"), "base64"));
    /** The access key itself is only in the user's app. */
    const accessHash = Buffer.from(need("KUMA_ACCESS_HASH"), "hex");
    const machines = httpMachines(need("KUMA_MACHINES_URL"));
    const openrouter = process.env.KUMA_OPENROUTER_URL;
    const chatgpt = process.env.KUMA_CHATGPT_URL;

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
        for (const window of windows)
            // A slow connection doesn't fill the memory with what is printed.
            if (
                message.type !== "terminal" ||
                message.data === null ||
                window.bufferedAmount < MAX_UNSENT
            )
                window.send(text);
    };
    // A computer that slept, or lost its network, sees that it stopped.
    setInterval(() => {
        for (const window of windows)
            if (window.bufferedAmount > MAX_LOST) window.terminate();
        push({ type: "alive" });
    }, ALIVE_MS).unref();
    const notHere = () =>
        Promise.reject(new Error("Do this in the app on your computer"));

    const changed = (...topics: Topic[]) => {
        push({ type: "changed", topics });
        if (topics.includes("triggers")) clock?.update();
    };
    let clock: Clock | null = null;

    let sandboxes!: Sandboxes;
    const lastWorkspace = (id: string) => `workspace:${id}`;
    /** A look isn't worth a sandbox: without one, as it was last seen. */
    const workspaceOf = async (session: StoredSession): Promise<Workspace> => {
        if (sandboxes.isUp(session.id)) {
            const seen = await sandboxes.ask<Workspace>(session, {
                name: "workspace",
            });
            core.store.setSetting(
                lastWorkspace(session.id),
                JSON.stringify(seen),
            );
            return seen;
        }
        const kept = core.store.setting(lastWorkspace(session.id));
        return kept
            ? (JSON.parse(kept) as Workspace)
            : { branch: null, files: null, instructions: null };
    };
    const core = await createCore({
        cipher,
        urls: {
            openrouter: openrouter ?? "https://openrouter.ai",
            chatgpt: chatgpt
                ? { auth: chatgpt, api: `${chatgpt}/v1` }
                : {
                      auth: "https://auth.openai.com",
                      api: "https://api.openai.com/v1",
                  },
            gemini: process.env.KUMA_GEMINI_URL ?? GEMINI_URL,
            groq: process.env.KUMA_GROQ_URL ?? GROQ_URL,
        },
        sandboxes: true,
        pages: { current: () => undefined, open: notHere },
        openExternal: notHere,
        changed,
        onEvent: (sessionId, event, seq) =>
            push({ type: "conversation", sessionId, event, seq }),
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
                attachments: { names: attachmentNames, read: readAttachments },
                onTerminal: (sessionId, data) =>
                    push({ type: "terminal", sessionId, data }),
            });
            return {
                pi: SANDBOX.pi,
                sessions: SANDBOX.sessions,
                extension: SANDBOX.extension,
                bridgeUrl: () => BRIDGE_URL,
                folder: () => SANDBOX.work,
                env: () => ({}),
                sessionFile: (file, id) => {
                    const name = basename(file);
                    // The sandbox says it: never another session's.
                    if (!isSessionFile(name, id))
                        throw new Error("Unexpected file from the sandbox");
                    return join(paths.sessions, name);
                },
                launch: (session, { args, env, secrets, token }, handlers) =>
                    sandboxes.launch(
                        session,
                        {
                            args,
                            // Another user than the agent's runs Pi there.
                            env: { ...env, ...secrets },
                            token,
                            files: piFiles(BRIDGE_URL),
                        },
                        handlers,
                    ),
                attachment: (_id, name) => `${SANDBOX.attachments}/${name}`,
                deliver: (id) => sandboxes.deliver(id),
                readFile: async (session, path) =>
                    Buffer.from(
                        await sandboxes.ask<string>(session, {
                            name: "file",
                            path,
                        }),
                        "base64",
                    ),
                away: {
                    workspace: (session) => workspaceOf(session),
                    diff: (session, path) =>
                        sandboxes.ask<string>(session, { name: "diff", path }),
                },
                ended: (id) => sandboxes.ended(id),
                remove: (id) =>
                    void sandboxes
                        .close(id)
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
        linkToken: clockToken,
        noAuth: true,
        auth: {
            user: () => null,
            error: null,
            signIn: notHere,
            signOut: notHere,
        },
        desktop: {
            pick: notHere,
            openExternal: notHere,
            trash: notHere,
            terminals: {
                open: (id, _folder, columns, rows) =>
                    sandboxes.openTerminal(
                        core.store.session(id)!,
                        columns,
                        rows,
                    ),
                write: (id, data) => sandboxes.writeTerminal(id, data),
                resize: (id, columns, rows) =>
                    sandboxes.resizeTerminal(id, columns, rows),
                close: (id) => {
                    sandboxes.closeTerminal(id);
                    core.store.setSetting(lastWorkspace(id), null);
                },
            },
        },
        changed,
    });

    const listAgain = async (model: string) => {
        const provider = providerOf(model);
        if (provider === "claude") return;
        const account = core.accounts[provider];
        if (!account.known().some((m) => m.id === model))
            await account.models();
    };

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
            await Promise.all(
                (
                    [
                        ["openrouter", setup.openrouterKey],
                        ["gemini", setup.geminiKey],
                        ["groq", setup.groqKey],
                    ] as const
                ).map(async ([provider, key]) => {
                    const account = core.accounts[provider];
                    if (account.key() === key) return;
                    account.adopt(key);
                    // A session that starts now needs to know what its model takes.
                    if (key) await account.models();
                }),
            );
            core.store.setSetting("model", setup.model);
            core.store.mirror(setup);
            core.skills.mirror(setup.skills);
            changed("profiles", "skills", "groups");
            return json(response, 200, null);
        }
        if (pathname === "/chatgpt") {
            const { secret: given } = JSON.parse(
                (await readBody(request, MAX_BODY)).toString(),
            ) as { secret: string | null };
            const account = core.accounts.chatgpt;
            const hash =
                given && createHash("sha256").update(given).digest("hex");
            // Sent again, when the first answer was lost: it may have been
            // renewed since, and the one that was sent is of no more use.
            if (!hash || core.store.setting(TAKEN) !== hash) {
                await account.endSession();
                if (given) account.adopt(given);
                core.store.setSetting(TAKEN, hash);
                if (given) await account.models();
            }
            return json(response, 200, null);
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
        if (method === "createSession" || method === "updateSession") {
            const { model } = (args.at(-1) ?? {}) as { model?: string | null };
            // The app may know of one that came out since.
            if (model) await listAgain(model);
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
        // Nothing else listens to it here, and an error would end the server.
        socket.on("error", () => socket.destroy());
        const [pathname] = (request.url ?? "/").split("?");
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
            // What is typed comes this way: it is quicker, and in order.
            connected.on("message", (data: Buffer) => {
                let typed: { method?: string; args: unknown[] };
                try {
                    typed = JSON.parse(data.toString()) as typeof typed;
                } catch {
                    return;
                }
                const { method, args } = typed;
                if (!Array.isArray(args) || typeof args[0] !== "string") return;
                if (method === "writeTerminal")
                    api.writeTerminal(
                        ...(args as Parameters<typeof api.writeTerminal>),
                    );
                if (method === "resizeTerminal")
                    api.resizeTerminal(
                        ...(args as Parameters<typeof api.resizeTerminal>),
                    );
            });
            connected.on("error", () => undefined);
            connected.on("close", () => windows.delete(connected));
        });
    });

    // What was running when the server stopped isn't any more.
    core.hub.mcp.connectAll();
    core.triggers.next();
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
