/**
 * The app's side of Kuma's server: its sessions, routines and artefacts show
 * next to this computer's, and each call goes to where its session is.
 */
import type { ApiMethod, KumaApi, PushMessage } from "#shared/api";
import type { RemoteSetup } from "#shared/remote";
import { REMOTE_VERSION } from "#shared/remote";
import type {
    Account,
    Artefact,
    RemoteState,
    Session,
    Topic,
    Trigger,
} from "#shared/types";
import type { RemoteUsage } from "#shared/usage";
import { basename } from "node:path";
import WebSocket from "ws";
import type { ServerAccess } from "./modal";
import type { Store } from "./store";
import { checkName } from "./triggers";

const SECRET = "remote";
/** What links the server to the account. Kept, to unlink it when it is off. */
const LINK = "remote:link";
const RETRY_MS = 5000;
const MAX_RETRY_MS = 60_000;
/** The server says something every 20 s. */
const SILENCE_MS = 65_000;
/** The server may have to wake up. */
const CALL_MS = 90_000;
/** Watching keeps the server awake, which is paid for. */
const WATCH_IDLE_MS = 2 * 60_000;
const LOOK_EVERY_MS = 60_000;
/** A profile is saved in several steps. */
const SETUP_AFTER_MS = 2000;

/** The server got busy while its update was prepared. */
class BusyError extends Error {}

/** What `Remote` says itself: the app adds what the server can run. */
export type ServerState = Omit<RemoteState, "providers" | "model">;

/** The sign-in to ChatGPT made on this computer for the server. */
export interface ChatGptForServer {
    signIn: () => Promise<void>;
    cancel: () => void;
    state: () => Account;
    /** What to hand over, once signed in. */
    secret: () => string | null;
    /** The server has it: this computer has no more use for it. */
    handedOver: () => void;
}

type Listed = "listSessions" | "listTriggers" | "listArtefacts";

export class Remote {
    private sessions: Session[] = [];
    private triggers: Trigger[] = [];
    private artefacts: Artefact[] = [];
    private readonly approvals = new Set<string>();
    /** Side chats of its sessions, which are in no list. */
    private readonly sides = new Set<string>();
    /** Sessions whose terminal is open there. */
    private readonly terminals = new Set<string>();
    private current: Omit<ServerState, "chatgpt"> = {
        status: "none",
        error: null,
    };
    /** The server's own sign-in, as it last said. */
    private chatgpt: Account = { status: "none", error: null };
    private handing: Promise<void> | null = null;
    private socket: WebSocket | null = null;
    private idle: NodeJS.Timeout | null = null;
    private again: NodeJS.Timeout | null = null;
    private sentSetup = "";
    private setupTimer: NodeJS.Timeout | null = null;
    private lookedAt = 0;
    /** Who the gateway knows the server of. */
    private linkedTo: string | null = null;
    private outdated = false;
    private clockError: string | null = null;
    /** Once: what failed would fail again. */
    private triedUpdate = false;

    constructor(
        private readonly options: {
            store: Store;
            setup: () => RemoteSetup;
            changed: (...topics: Topic[]) => void;
            push: (message: PushMessage) => void;
            deploy: (
                earlier: ServerAccess | null,
                beforeSwitch: () => Promise<void>,
            ) => Promise<ServerAccess>;
            /** Whether an older server is updated without asking. */
            updates: boolean;
            delete: () => Promise<void>;
            usage: () => Promise<RemoteUsage>;
            /** The MonsieurTis account, for triggers. */
            account: () => Promise<{ user: string; token: string } | null>;
            gateway: string;
            chatgpt: ChatGptForServer;
        },
    ) {}

    state = (): ServerState => {
        const { chatgpt } = this.options;
        const { status, error } = chatgpt.state();
        return {
            ...this.current,
            chatgpt:
                status !== "none"
                    ? { status: "waiting", error: null }
                    : this.chatgpt.status === "ready"
                      ? this.chatgpt
                      : { status: "none", error: error ?? this.chatgpt.error },
        };
    };

    private access(): ServerAccess | null {
        const kept = this.options.store.secret(SECRET);
        return kept ? (JSON.parse(kept) as ServerAccess) : null;
    }

    private become(status: RemoteState["status"], error: string | null = null) {
        this.current = {
            status,
            error,
            outdated: this.outdated,
            clockError: this.clockError,
        };
        this.options.changed("state");
    }

    // ---- the server ---------------------------------------------------------

    async deploy() {
        if (this.current.status === "deploying") return;
        this.become("deploying");
        try {
            await this.put(() => Promise.resolve());
        } catch (error) {
            this.become("error", (error as Error).message);
            throw error;
        }
    }

    private async put(beforeSwitch: () => Promise<void>) {
        const access = await this.options.deploy(this.access(), beforeSwitch);
        this.options.store.setSecret(SECRET, JSON.stringify(access));
        this.sentSetup = "";
        // It may still be the earlier server's.
        this.socket?.terminate();
        await this.connect();
    }

    /**
     * Brings an older server to this version, when nothing would be cut off
     * there. A session that waits for the user goes on after it.
     */
    private async update() {
        if (
            !this.options.updates ||
            !this.outdated ||
            this.triedUpdate ||
            this.busy ||
            this.current.status !== "ready"
        )
            return;
        this.triedUpdate = true;
        this.become("deploying");
        try {
            await this.put(async () => {
                await this.refresh(["sessions"]);
                if (this.busy) throw new BusyError();
            });
        } catch (error) {
            // The earlier one still runs.
            if (error instanceof BusyError) {
                this.triedUpdate = false;
                this.become("ready");
                this.watch();
            } else this.become("ready", (error as Error).message);
        }
    }

    // ---- its ChatGPT ----------------------------------------------------------

    /**
     * The browser only comes back to the computer it runs on: the sign-in is
     * made here, then handed over. The server renews it from then on.
     */
    async connectChatGpt() {
        if (this.current.status !== "ready" || this.outdated)
            throw new Error("Remote isn't ready: try again once it is");
        await this.options.chatgpt.signIn();
    }

    /** Does nothing until the user is through in the browser. */
    handOver(): Promise<void> {
        this.handing ??= this.giveChatGpt().finally(
            () => (this.handing = null),
        );
        return this.handing;
    }

    private async giveChatGpt() {
        const { chatgpt } = this.options;
        const secret = chatgpt.secret();
        if (!secret || !this.access()) return;
        // Kept when it fails: it is tried again at the next connection.
        await this.post("/chatgpt", { secret });
        this.chatgpt = { status: "ready", error: null };
        chatgpt.handedOver();
        this.options.changed("state");
    }

    async disconnectChatGpt() {
        this.options.chatgpt.cancel();
        await this.post("/chatgpt", { secret: null });
        this.chatgpt = { status: "none", error: null };
        this.options.changed("state");
    }

    async delete() {
        // OpenAI would keep it as connected for a month.
        if (this.chatgpt.status === "ready")
            await this.disconnectChatGpt().catch(() => undefined);
        this.close();
        await this.unlink().catch(() => undefined);
        await this.options.delete();
        this.options.store.setSecret(SECRET, null);
        this.options.store.setSecret(LINK, null);
        this.sessions = [];
        this.triggers = [];
        this.artefacts = [];
        this.outdated = false;
        this.clockError = null;
        this.chatgpt = { status: "none", error: null };
        this.become("none");
        this.options.changed("sessions", "triggers", "artefacts");
    }

    /** Reads what the server has, and follows it for a while. */
    async connect() {
        if (!this.access()) return;
        if (this.current.status !== "ready") this.become("connecting");
        try {
            const [state] = await Promise.all([
                this.ask("getState") as Promise<{
                    version?: number;
                    clockError?: string | null;
                    linkToken?: string | null;
                    accounts?: { chatgpt: Account };
                }>,
                this.refresh(["sessions", "triggers", "artefacts"]),
            ]);
            const { version = 1, clockError = null, linkToken } = state;
            if (linkToken) this.options.store.setSecret(LINK, linkToken);
            this.lookedAt = Date.now();
            this.outdated = version < REMOTE_VERSION;
            this.clockError = clockError;
            if (state.accounts) this.chatgpt = state.accounts.chatgpt;
            this.become("ready");
            if (!this.outdated) void this.handOver().catch(() => undefined);
            this.watch();
            this.setupChanged();
            // Triggers say it when this fails, and it is tried again.
            void this.link().catch(() => undefined);
            // Side chats are in no list: once quiet, `watch` does it.
            if (this.sides.size === 0) void this.update();
        } catch (error) {
            this.become("error", (error as Error).message);
        }
    }

    /**
     * Webhooks and routines go through MonsieurTis's gateway, which only calls
     * a server that is linked to an account.
     */
    private async link() {
        const account = await this.options.account();
        if (!account || this.linkedTo === account.user) return;
        if (await this.tellGateway("PUT", account.token))
            this.linkedTo = account.user;
    }

    private async unlink() {
        this.linkedTo = null;
        const account = await this.options.account();
        if (account) await this.tellGateway("DELETE", account.token);
    }

    /** `false`: there is no server that it could call. */
    private async tellGateway(method: "PUT" | "DELETE", token: string) {
        const link = this.options.store.secret(LINK);
        if (!link) return false;
        const response = await fetch(
            `${this.options.gateway}/servers/${link}`,
            {
                method,
                headers: { Authorization: `Bearer ${token}` },
                signal: AbortSignal.timeout(CALL_MS),
            },
        ).catch(() => null);
        if (!response?.ok)
            throw new Error("MonsieurTis can't be reached: try again");
        return true;
    }

    /** Reads again what may have run there while nobody was watching. */
    look() {
        if (this.socket || !["ready", "error"].includes(this.current.status))
            return;
        if (Date.now() - this.lookedAt < LOOK_EVERY_MS) return;
        this.lookedAt = Date.now();
        void this.connect();
    }

    /**
     * What runs there by itself has to have the profile as it is now, not as it
     * was when its session was last started from here.
     */
    setupChanged() {
        if (!this.triggers.some((t) => t.enabled)) return;
        if (this.setupTimer) clearTimeout(this.setupTimer);
        this.setupTimer = setTimeout(
            () => void this.sendSetup().catch(() => undefined),
            SETUP_AFTER_MS,
        );
    }

    close() {
        if (this.setupTimer) clearTimeout(this.setupTimer);
        if (this.idle) clearTimeout(this.idle);
        if (this.again) clearTimeout(this.again);
        const { socket } = this;
        this.socket = null;
        socket?.close();
    }

    private get busy() {
        // One that waits for the user does so without the server.
        return (
            this.terminals.size > 0 ||
            this.sessions.some((s) => s.status === "running")
        );
    }

    private watch() {
        if (this.idle) clearTimeout(this.idle);
        this.idle = setTimeout(() => {
            if (this.busy) return this.watch();
            this.close();
            void this.update();
        }, WATCH_IDLE_MS);
        if (this.socket) return;
        const access = this.access();
        if (!access) return;
        const socket = new WebSocket(
            `${access.url.replace(/^http/, "ws")}/events`,
            { headers: { Authorization: `Bearer ${access.key}` } },
        );
        this.socket = socket;
        let silence: NodeJS.Timeout | null = null;
        socket.on("open", () => this.options.push({ type: "reconnected" }));
        socket.on("message", (data: Buffer) => {
            const message = JSON.parse(data.toString()) as PushMessage;
            // One of before doesn't say it.
            if (message.type === "alive")
                silence ??= setTimeout(
                    () => socket.terminate(),
                    SILENCE_MS,
                ).unref();
            silence?.refresh();
            this.receive(message);
        });
        socket.on("error", () => undefined);
        socket.on("close", () => {
            if (silence) clearTimeout(silence);
            if (this.socket !== socket) return;
            this.socket = null;
            for (const sessionId of this.terminals)
                this.options.push({ type: "terminal", sessionId, data: null });
            this.terminals.clear();
            this.retry(RETRY_MS);
        });
    }

    /** Until it is back, or nothing runs there. */
    private retry(ms: number) {
        if (this.again) clearTimeout(this.again);
        this.again = setTimeout(() => {
            if (this.socket || !this.busy) return;
            void this.connect().then(() => {
                if (!this.socket) this.retry(Math.min(ms * 2, MAX_RETRY_MS));
            });
        }, ms).unref();
    }

    private receive(message: PushMessage) {
        if (message.type === "changed") {
            void this.refresh(message.topics).catch(() => undefined);
            if (message.topics.includes("state"))
                void this.ask("getState")
                    .then(({ clockError = null, accounts }) => {
                        this.clockError = clockError;
                        this.chatgpt = accounts.chatgpt;
                        if (this.current.status === "ready")
                            this.become("ready");
                    })
                    .catch(() => undefined);
            const own = ["memories"] as const;
            const topics = own.filter((t) => message.topics.includes(t));
            if (topics.length > 0) this.options.changed(...topics);
            return;
        }
        if (message.type === "terminal") {
            if (message.data === null) this.terminals.delete(message.sessionId);
            return this.options.push(message);
        }
        if (message.type !== "conversation") return;
        // It goes on: a side chat is in no list that would say so.
        this.watch();
        const { event } = message;
        if (event.type === "kuma_approvals")
            for (const { id } of event.approvals) this.approvals.add(id);
        this.options.push(message);
    }

    private async refresh(topics: Topic[]) {
        const lists = {
            sessions: "listSessions",
            triggers: "listTriggers",
            artefacts: "listArtefacts",
        } as const satisfies Partial<Record<Topic, Listed>>;
        const wanted = (["sessions", "triggers", "artefacts"] as const).filter(
            (topic) => topics.includes(topic),
        );
        await Promise.all(
            wanted.map(async (topic) => {
                const items = await this.ask(lists[topic]);
                this[topic] = items.map((item) => ({
                    ...item,
                    remote: true,
                })) as never;
            }),
        );
        if (wanted.length > 0) this.options.changed(...wanted);
    }

    // ---- calls ----------------------------------------------------------------

    private async post(path: string, body: unknown): Promise<unknown> {
        const access = this.access();
        if (!access) throw new Error("Set up Remote in Settings first");
        let response: Response;
        try {
            response = await fetch(`${access.url}${path}`, {
                method: "POST",
                headers: { Authorization: `Bearer ${access.key}` },
                body: JSON.stringify(body),
                signal: AbortSignal.timeout(CALL_MS),
            });
        } catch {
            throw new Error("Kuma's server can't be reached");
        }
        const answer = (await response.json().catch(() => null)) as {
            error?: string;
        } | null;
        if (!response.ok)
            throw new Error(answer?.error ?? "Kuma's server didn't answer");
        return answer;
    }

    ask<TMethod extends ApiMethod>(
        method: TMethod,
        ...args: Parameters<KumaApi[TMethod]>
    ) {
        return this.post(`/api/${method}`, args) as Promise<
            Awaited<ReturnType<KumaApi[TMethod]>>
        >;
    }

    /** The profiles, skills and groups are this computer's. */
    private async sendSetup() {
        const setup = this.options.setup();
        const text = JSON.stringify(setup);
        if (text === this.sentSetup) return;
        await this.post("/setup", setup);
        this.sentSetup = text;
    }

    /** `api`, with what the server has added to it. */
    join(api: KumaApi): KumaApi {
        const session = (id: string) =>
            this.sides.has(id) || this.sessions.some((s) => s.id === id);
        const trigger = (id: string) => this.triggers.some((t) => t.id === id);
        const artefact = (id: string) =>
            this.artefacts.some((a) => a.id === id);

        /** Sends a call about one of the server's to the server. */
        const by = <TMethod extends ApiMethod>(
            method: TMethod,
            isRemote: (id: string) => boolean,
            topic?: Topic,
        ): KumaApi[TMethod] =>
            ((...args: any[]) => {
                if (!isRemote(args[0] as string))
                    return (api[method] as (...a: unknown[]) => unknown)(
                        ...args,
                    );
                return (async () => {
                    await this.sendSetup();
                    const answer = await this.ask(
                        method,
                        ...(args as Parameters<KumaApi[TMethod]>),
                    );
                    if (topic) await this.refresh([topic]);
                    this.watch();
                    return answer;
                })();
            }) as KumaApi[TMethod];

        /** What is typed goes on the open connection: quicker, and in order. */
        const typed = <TMethod extends "writeTerminal" | "resizeTerminal">(
            method: TMethod,
        ): KumaApi[TMethod] => {
            const send = by(method, session) as (...args: unknown[]) => unknown;
            return ((...args: [string, ...unknown[]]) => {
                if (
                    !session(args[0]) ||
                    this.socket?.readyState !== WebSocket.OPEN
                )
                    return send(...args);
                this.socket.send(JSON.stringify({ method, args }));
                this.watch();
            }) as KumaApi[TMethod];
        };
        const beside = (method: "openSideChat" | "clearSideChat") =>
            (async (id: string) => {
                if (!session(id)) return api[method](id);
                await this.sendSetup();
                const side = await this.ask(method, id);
                this.sides.add(side);
                this.watch();
                return side;
            }) as unknown as KumaApi["openSideChat"];

        const joined: KumaApi = {
            ...api,
            deployRemote: () => this.deploy(),
            deleteRemote: () => this.delete(),
            connectRemoteChatGpt: () => this.connectChatGpt(),
            cancelRemoteChatGpt: () => this.options.chatgpt.cancel(),
            disconnectRemoteChatGpt: () => this.disconnectChatGpt(),
            signOutOf: async (provider) => {
                await api.signOutOf(provider);
                if (provider !== "chatgpt") return;
                this.options.chatgpt.cancel();
                if (this.chatgpt.status === "ready")
                    await this.disconnectChatGpt();
            },
            getRemoteUsage: async () =>
                this.access() ? this.options.usage() : null,
            signOut: async () => {
                // First: it takes the account to say it.
                const told = await this.unlink().then(
                    () => true,
                    () => false,
                );
                await api.signOut();
                if (!told)
                    throw new Error(
                        "You are signed out, but MonsieurTis couldn't be told: remote webhooks and routines may go on",
                    );
            },

            listSessions: () => [...api.listSessions(), ...this.sessions],
            createSession: async ({ remote, ...input }) => {
                if (!remote) return api.createSession(input);
                await this.sendSetup();
                const id = await this.ask("createSession", input);
                await this.refresh(["sessions"]);
                this.watch();
                return id;
            },
            updateSession: by("updateSession", session, "sessions"),
            deleteSession: by("deleteSession", session, "sessions"),
            sendMessage: by("sendMessage", session),
            stopSession: by("stopSession", session),
            openSession: ((id: string) => {
                if (!session(id)) return api.openSession(id);
                return this.ask("openSession", id).then((conversation) => {
                    for (const a of conversation.approvals)
                        this.approvals.add(a.id);
                    this.watch();
                    return conversation;
                });
            }) as KumaApi["openSession"],
            answerApproval: by("answerApproval", (id) =>
                this.approvals.has(id),
            ),

            answerQuestion: by("answerQuestion", (id) =>
                this.approvals.has(id),
            ),

            readWorkspace: by("readWorkspace", session),
            readDiff: by("readDiff", session),
            readSessionFile: by("readSessionFile", session),
            reveal: async (id, path) => {
                if (!session(id)) return api.reveal(id, path);
                if (!path) return;
                const data = await joined.readSessionFile(id, path);
                await api.saveFile(basename(path), data, "base64");
            },
            openSideChat: beside("openSideChat"),
            clearSideChat: beside("clearSideChat"),
            openTerminal: async (id, columns, rows) => {
                if (!session(id)) return api.openTerminal(id, columns, rows);
                // First: what it prints may come before the answer.
                this.terminals.add(id);
                this.watch();
                try {
                    return await this.ask("openTerminal", id, columns, rows);
                } catch (error) {
                    this.terminals.delete(id);
                    throw error;
                }
            },
            writeTerminal: typed("writeTerminal"),
            resizeTerminal: typed("resizeTerminal"),

            listArtefacts: () => [...api.listArtefacts(), ...this.artefacts],
            renameArtefact: by("renameArtefact", artefact, "artefacts"),
            deleteArtefact: by("deleteArtefact", artefact, "artefacts"),
            readArtefact: ((id: string) => {
                if (!artefact(id)) return api.readArtefact(id);
                if (!this.outdated) return this.ask("readArtefact", id);
                // It only had pages.
                return this.post("/artefact", id).then((content) =>
                    typeof content === "string"
                        ? { kind: "html", content }
                        : null,
                );
            }) as KumaApi["readArtefact"],
            getArtefactState: by("getArtefactState", artefact),
            setArtefactState: by("setArtefactState", artefact),

            listTriggers: () => [...api.listTriggers(), ...this.triggers],
            saveTrigger: (({ remote, ...input }) => {
                // Both places' names are in the same list.
                checkName(input, joined.listTriggers());
                const away =
                    remote ||
                    input.kind === "webhook" ||
                    (input.id && trigger(input.id));
                if (!away) return api.saveTrigger(input);
                return (async () => {
                    if (this.outdated)
                        throw new Error(
                            this.current.status === "deploying"
                                ? "Remote is being updated: try again in a few minutes"
                                : "Update Remote in Settings first",
                        );
                    await this.link();
                    await this.sendSetup();
                    const { timeZone } =
                        Intl.DateTimeFormat().resolvedOptions();
                    const id = await this.ask("saveTrigger", {
                        ...input,
                        timeZone,
                    });
                    await this.refresh(["triggers"]);
                    return id;
                })();
            }) as KumaApi["saveTrigger"],
            deleteTrigger: by("deleteTrigger", trigger, "triggers"),
            runTrigger: by("runTrigger", trigger, "sessions"),
        };
        return joined;
    }
}
