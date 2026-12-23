/** Runs the sessions: one Pi process each, started when there is work. */
import type { Conversation, ConversationEvent } from "#shared/conversation";
import {
    conversationFromSession,
    emptyConversation,
    reduceConversation,
    textOf,
} from "#shared/conversation";
import type { Approval, RunStatus, Session } from "#shared/types";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { Bridge } from "./bridge";
import type { Ask, ConnectorHub } from "./connectors/hub";
import { hasSkill } from "./grants";
import { paths } from "./paths";
import { PiProcess } from "./pi-process";
import { systemPrompt } from "./prompt";
import type { Skills } from "./skills";
import type { Store, StoredSession } from "./store";

const KEEP_WARM_MS = 10 * 60_000;

interface Running {
    pi: PiProcess;
    token: string;
    /** What the process was started with: a change needs a new one. */
    signature: string;
    idleTimer: NodeJS.Timeout | null;
}

interface PendingApproval extends Approval {
    key: string;
    resolve: (allowed: boolean) => void;
}

export interface SessionsOptions {
    store: Store;
    skills: Skills;
    bridge: () => Bridge;
    hub: () => ConnectorHub;
    piCli: string;
    extension: string;
    bridgeUrl: () => string;
    defaultModel: () => string;
    onEvent: (sessionId: string, event: ConversationEvent) => void;
    onChange: () => void;
    /** A session finished, failed or needs an answer. */
    onAttention: (session: StoredSession, message: string) => void;
}

export class Sessions {
    private readonly running = new Map<string, Running>();
    private readonly starting = new Map<string, Promise<Running>>();
    private readonly conversations = new Map<string, Conversation>();
    private readonly approvals = new Map<string, PendingApproval>();
    private readonly allowed = new Map<string, Set<string>>();

    constructor(private readonly options: SessionsOptions) {}

    list(): Session[] {
        return this.options.store
            .sessions()
            .map(({ piFile: _, ...session }) => ({
                ...session,
                status: this.status(session.id),
            }));
    }

    status(id: string): RunStatus {
        return this.conversations.get(id)?.status ?? "idle";
    }

    conversation(id: string): Conversation {
        const live = this.conversations.get(id);
        if (live) return live;
        const file = this.options.store.session(id)?.piFile;
        if (!file || !existsSync(file)) return emptyConversation();
        return conversationFromSession(readFileSync(file, "utf8"));
    }

    folder(session: StoredSession): string {
        if (session.folder) return session.folder;
        const own = join(paths.workspaces, session.id);
        mkdirSync(own, { recursive: true });
        return own;
    }

    /** Sends a message; one sent during a run reaches the agent mid-run. */
    async send(id: string, message: string): Promise<void> {
        const session = this.get(id);
        const before = this.conversation(id);
        this.conversations.set(id, before);
        const busy = before.status === "running" || before.status === "waiting";
        if (!busy)
            this.push(id, {
                type: "kuma_status",
                status: "running",
                error: null,
            });
        this.options.store.updateSession(id, { updatedAt: Date.now() });
        this.options.onChange();
        try {
            const { pi } = await this.process(session, busy);
            await pi.request({
                type: "prompt",
                message,
                streamingBehavior: "steer",
            });
        } catch (error) {
            // During a run, only this message failed.
            if (!busy) this.fail(id, (error as Error).message);
            throw error;
        }
    }

    async stop(id: string): Promise<string[]> {
        this.dropApprovals(id);
        const running = this.running.get(id);
        if (!running) return [];
        const queue = await running.pi.request<{
            steering: string[];
            followUp: string[];
        }>({ type: "clear_queue" });
        await running.pi.request({ type: "abort" });
        return [...queue.steering, ...queue.followUp];
    }

    remove(id: string) {
        this.close(id);
        this.conversations.delete(id);
        this.allowed.delete(id);
        const file = this.options.store.session(id)?.piFile;
        this.options.store.deleteSession(id);
        if (file) rmSync(file, { force: true });
        rmSync(join(paths.runtime, `${id}.sb`), { force: true });
        rmSync(join(paths.workspaces, id), { recursive: true, force: true });
    }

    closeAll() {
        for (const id of [...this.running.keys()]) {
            this.close(id);
            // Read again from its file next time.
            this.conversations.delete(id);
        }
    }

    // ---- approvals ---------------------------------------------------------

    ask: Ask = ({ session, title, detail, key, signal }) => {
        if (this.allowed.get(session.id)?.has(key))
            return Promise.resolve(true);
        return new Promise((resolve) => {
            const id = randomUUID();
            const finish = (allowed: boolean) => {
                if (!this.approvals.delete(id)) return;
                this.pushApprovals(session.id);
                resolve(allowed);
            };
            this.approvals.set(id, {
                id,
                sessionId: session.id,
                title,
                detail: detail.slice(0, 10_000),
                key,
                resolve: finish,
            });
            signal.addEventListener("abort", () => finish(false));
            this.pushApprovals(session.id);
            this.options.onAttention(session, title);
        });
    };

    answer(id: string, answer: "once" | "session" | "deny") {
        const approval = this.approvals.get(id);
        if (!approval) return;
        if (answer === "session") {
            const keys = this.allowed.get(approval.sessionId) ?? new Set();
            this.allowed.set(approval.sessionId, keys.add(approval.key));
            // The same question may be waiting more than once.
            for (const other of [...this.approvals.values()])
                if (
                    other.sessionId === approval.sessionId &&
                    other.key === approval.key
                )
                    other.resolve(true);
            return;
        }
        approval.resolve(answer === "once");
    }

    private dropApprovals(sessionId: string) {
        for (const approval of [...this.approvals.values()])
            if (approval.sessionId === sessionId) approval.resolve(false);
    }

    private pushApprovals(sessionId: string) {
        const approvals = [...this.approvals.values()]
            .filter((a) => a.sessionId === sessionId)
            .map(({ id, title, detail }) => ({ id, sessionId, title, detail }));
        this.push(sessionId, { type: "kuma_approvals", approvals });
        const status = this.status(sessionId);
        if (approvals.length > 0 && status === "running")
            this.push(sessionId, { type: "kuma_status", status: "waiting" });
        if (approvals.length === 0 && status === "waiting")
            this.push(sessionId, { type: "kuma_status", status: "running" });
        this.options.onChange();
    }

    // ---- processes ---------------------------------------------------------

    private async process(
        session: StoredSession,
        busy: boolean,
    ): Promise<Running> {
        const starting = this.starting.get(session.id);
        if (starting) return starting;
        const current = this.running.get(session.id);
        if (current) {
            if (current.idleTimer) clearTimeout(current.idleTimer);
            current.idleTimer = null;
            if (busy || current.signature === this.signature(session))
                return current;
            this.close(session.id);
        }
        const start = this.start(session).finally(() =>
            this.starting.delete(session.id),
        );
        this.starting.set(session.id, start);
        return start;
    }

    private signature(session: StoredSession): string {
        const { store, hub } = this.options;
        const profile = store.profile(session.profileId);
        return JSON.stringify([
            session.model ?? this.options.defaultModel(),
            profile,
            this.grantedSkills(session).map((s) => [s.name, s.description]),
            hub().piTools(profile),
            hub().agentTools(session).tools,
        ]);
    }

    private grantedSkills(session: StoredSession) {
        const profile = this.options.store.profile(session.profileId);
        return this.options.skills
            .list()
            .filter((s) => hasSkill(profile, s.name));
    }

    private async start(session: StoredSession): Promise<Running> {
        const { store, hub, bridge } = this.options;
        const folder = this.folder(session);
        if (!existsSync(folder)) throw new Error(`Folder not found: ${folder}`);
        const profile = store.profile(session.profileId);
        const agentTools = hub().agentTools(session).tools;
        const search = agentTools.some((t) => t.deferred);
        const tools = [
            ...hub().piTools(profile),
            // Pi keeps the deferred ones registered: they start with "mcp__".
            ...agentTools.filter((t) => !t.deferred).map((t) => t.name),
            ...(search ? ["tool_search"] : []),
        ];
        const token = randomBytes(32).toString("base64url");
        bridge().admit(token, session.id);

        const env: Record<string, string> = {
            KUMA_BRIDGE_URL: this.options.bridgeUrl(),
            KUMA_BRIDGE_TOKEN: token,
            // What Pi sends the bridge as Groq's key.
            GROQ_API_KEY: token,
            PI_OFFLINE: "1",
        };
        for (const name of [
            "HOME",
            "PATH",
            "USER",
            "SHELL",
            "LANG",
            "TMPDIR",
            "SSH_AUTH_SOCK",
        ])
            if (process.env[name]) env[name] = process.env[name];

        const signature = this.signature(session);
        const pi = new PiProcess(
            {
                cli: this.options.piCli,
                cwd: folder,
                env,
                args: [
                    "--mode",
                    "rpc",
                    "--agent-dir",
                    paths.pi,
                    "--session-dir",
                    paths.sessions,
                    "--session-id",
                    session.id,
                    "--provider",
                    "groq",
                    "--model",
                    session.model ?? this.options.defaultModel(),
                    "--no-extensions",
                    "--extension",
                    this.options.extension,
                    ...(search ? ["--extension", "builtin:tool-search"] : []),
                    "--no-skills",
                    "--no-prompt-templates",
                    "--no-themes",
                    "--no-approve",
                    // Without a folder of the user's, there is nothing to read.
                    ...(session.folder ? [] : ["--no-context-files"]),
                    "--system-prompt",
                    systemPrompt({
                        profile,
                        skills: this.grantedSkills(session),
                        memories: profile.memory
                            ? store.memories(profile.id)
                            : [],
                        triggered: session.kind !== "session",
                    }),
                    ...(tools.length > 0
                        ? ["--tools", tools.join(",")]
                        : ["--no-tools"]),
                ],
            },
            {
                onEvent: (event) => this.onPiEvent(session.id, event),
                onExit: (reason) => {
                    bridge().revoke(token);
                    if (this.running.get(session.id)?.pi !== pi) return;
                    this.running.delete(session.id);
                    this.dropApprovals(session.id);
                    if (this.status(session.id) !== "idle")
                        this.fail(session.id, reason);
                },
            },
        );
        const running: Running = { pi, token, signature, idleTimer: null };
        this.running.set(session.id, running);
        const state = await pi.request<{ sessionFile?: string }>({
            type: "get_state",
        });
        if (state.sessionFile)
            store.updateSession(session.id, { piFile: state.sessionFile });
        return running;
    }

    private close(id: string) {
        const running = this.running.get(id);
        if (!running) return;
        this.running.delete(id);
        if (running.idleTimer) clearTimeout(running.idleTimer);
        this.options.bridge().revoke(running.token);
        this.dropApprovals(id);
        running.pi.kill();
    }

    private onPiEvent(id: string, event: Record<string, any>) {
        const session = this.options.store.session(id);
        if (!session) return;
        if (event.type === "message_end") {
            const { role, content } = event.message as {
                role: string;
                content: unknown;
            };
            const text = textOf(content).trim();
            if (text && (role === "user" || role === "assistant"))
                this.options.store.addMessage(id, text);
        }
        this.push(id, event as ConversationEvent);
        if (event.type !== "agent_settled") return;

        const last = this.conversation(id).items.at(-1);
        const error =
            last?.type === "assistant" && last.error && !event.aborted
                ? last.error
                : null;
        this.push(id, {
            type: "kuma_status",
            status: error ? "error" : "idle",
            error: null,
        });
        this.options.store.updateSession(id, {
            updatedAt: Date.now(),
            unread: !event.aborted,
        });
        this.options.onChange();
        if (!event.aborted)
            this.options.onAttention(session, error ? "Failed" : "Done");
        const running = this.running.get(id);
        if (running)
            running.idleTimer = setTimeout(() => {
                this.close(id);
                this.conversations.delete(id);
                this.options.onChange();
            }, KEEP_WARM_MS);
    }

    private fail(id: string, error: string) {
        this.push(id, { type: "kuma_status", status: "error", error });
        this.options.store.updateSession(id, { unread: true });
        this.options.onChange();
    }

    private push(id: string, event: ConversationEvent) {
        this.conversations.set(
            id,
            reduceConversation(this.conversation(id), event),
        );
        this.options.onEvent(id, event);
    }

    private get(id: string): StoredSession {
        const session = this.options.store.session(id);
        if (!session) throw new Error("This session was deleted");
        return session;
    }
}
