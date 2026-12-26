/** Runs the sessions: one process each, Pi or Claude Code, started when there is work. */
import { asTyped, splitFiles } from "#shared/attachments";
import type { Conversation, ConversationEvent } from "#shared/conversation";
import {
    conversationFromSession,
    emptyConversation,
    reduceConversation,
    textOf,
    transcriptOf,
} from "#shared/conversation";
import type { Provider } from "#shared/models";
import { providerOf, PROVIDERS } from "#shared/models";
import { RESUME_COMMAND, RESUME_TEXT } from "#shared/resume";
import type { Approval, RunStatus, Session } from "#shared/types";
import { randomBytes, randomUUID } from "node:crypto";
import { appendFileSync, existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { AgentProcess } from "./agent-process";
import { promptOf, removeAttachments } from "./attachments";
import type { Bridge } from "./bridge";
import { ClaudeProcess, ClaudeRecord } from "./claude-process";
import { findClaude } from "./claude-program";
import { projectInstructions } from "./claude-tools";
import type { Ask, AskUser, ConnectorHub, Question } from "./connectors/hub";
import { hasSkill } from "./grants";
import type { Answer, AnswerFormat, Json, Parked } from "./parked";
import { answerWith, markOf, parkedConversation, takeBack } from "./parked";
import { paths } from "./paths";
import { PiProcess } from "./pi-process";
import type { Place } from "./place";
import { systemPrompt } from "./prompt";
import type { Skills } from "./skills";
import type { Store, StoredSession } from "./store";

const KEEP_WARM_MS = 10 * 60_000;
/** Before trying again to stop a session that waits but also works. */
const PARK_RETRY_MS = 60_000;
/** How much of its session a side chat is told, in characters. */
const MAX_BESIDE = 60_000;

/** Ends the name of a conversation that Claude Code has. */
const CLAUDE_FILE = ".claude.jsonl";

interface Running {
    agent: AgentProcess;
    token: string;
    /** What the process was started with: a change needs a new one. */
    signature: string;
    idleTimer: NodeJS.Timeout | null;
}

interface PendingApproval extends Approval {
    key: string;
    mark: string;
    first: boolean;
    resolve: (answer: Omit<Answer, "mark">) => void;
}

/** What is known of the calls of the agent's last message. */
interface Batch {
    granted: Answer[];
    finished: Parked["finished"];
}

export interface SessionsOptions {
    store: Store;
    skills: Skills;
    bridge: () => Bridge;
    hub: () => ConnectorHub;
    place: () => Place;
    /** Brings back a conversation that is only online. */
    fetch?: (id: string) => Promise<void>;
    /** How long a process stays once it has nothing to do. */
    keepWarmMs?: number;
    /** How long one stays that waits for the user. Not set: for ever. */
    parkMs?: number;
    defaultModel: () => string;
    /** Claude Code says it has no login any more. */
    onSignedOut: () => void;
    /** Models were used. */
    onUsage: () => void;
    onEvent: (sessionId: string, event: ConversationEvent, seq: number) => void;
    onChange: () => void;
    /** A session finished, failed or needs an answer. */
    onAttention: (session: StoredSession, message: string) => void;
}

/** What an approval shows at most. */
const MAX_DETAIL = 100_000;

/** Others hold whole messages again, with their images. */
const isShown = ({ type, message }: Record<string, any>) =>
    type === "message_start"
        ? message?.role === "assistant"
        : !["agent_end", "turn_end"].includes(type as string);

export class Sessions {
    private readonly running = new Map<string, Running>();
    private readonly starting = new Map<string, Promise<Running>>();
    private readonly fetching = new Map<string, Promise<void>>();
    private readonly conversations = new Map<string, Conversation>();
    private readonly approvals = new Map<string, PendingApproval>();
    private readonly allowed = new Map<string, Set<string>>();
    private readonly batches = new Map<string, Batch>();
    /** Sessions that wait for the user without a process. */
    private readonly parked = new Map<string, Parked>();
    private readonly parkTimers = new Map<string, NodeJS.Timeout>();
    /** Those going on again: what to send once their calls are made. */
    private readonly resuming = new Map<
        string,
        { calls: Json[] | null; messages: string[] }
    >();
    /** Answers to questions that are about to be asked again. */
    private readonly decided = new Map<string, Parked["answers"]>();

    constructor(private readonly options: SessionsOptions) {}

    list(): Session[] {
        return this.options.store
            .sessions()
            .map(
                ({
                    piFile: _,
                    parentId: __,
                    parked: ___,
                    mentions: ____,
                    ...session
                }) => ({
                    ...session,
                    status: this.status(session.id),
                }),
            );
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

    /** Before a conversation is read: it may not be on this computer. */
    async ready(id: string): Promise<void> {
        const { store, fetch } = this.options;
        const session = store.session(id);
        if (
            !fetch ||
            !session?.piFile ||
            this.isOpen(id) ||
            this.conversations.has(id) ||
            existsSync(session.piFile) ||
            !store.copy(id)
        )
            return;
        const known = this.fetching.get(id);
        if (known) return known;
        const work = fetch(id).finally(() => this.fetching.delete(id));
        this.fetching.set(id, work);
        return work;
    }

    /** It is at work, or may go on by itself: its file isn't to be touched. */
    isOpen(id: string): boolean {
        return [
            this.running,
            this.starting,
            this.parked,
            this.resuming,
            this.fetching,
        ].some((those) => those.has(id));
    }

    /** Its file changed: it is read again. */
    forget(id: string) {
        this.conversations.delete(id);
    }

    folder(session: StoredSession): string {
        // A side chat looks where its session works.
        return this.options.place().folder(this.shown(session));
    }

    /** The session the user sees this one in. */
    private shown(session: StoredSession): StoredSession {
        return (
            (session.parentId &&
                this.options.store.session(session.parentId)) ||
            session
        );
    }

    /** What was said in the session a side chat is about. */
    private beside(session: StoredSession): string | null {
        return session.parentId
            ? transcriptOf(this.conversation(session.parentId), {
                  max: MAX_BESIDE,
                  results: true,
              })
            : null;
    }

    openSideChat(id: string): string {
        const { store } = this.options;
        const { folder, profileId, model } = this.get(id);
        const known = store.sideChat(id);
        if (!known)
            return store.addSession({
                kind: "session",
                title: "Side chat",
                folder,
                profileId,
                model,
                triggerId: null,
                parentId: id,
            }).id;
        store.updateSession(known.id, { profileId });
        return known.id;
    }

    clearSideChat(id: string): string {
        const known = this.options.store.sideChat(id);
        if (known) this.remove(known.id);
        return this.openSideChat(id);
    }

    /** How many events there were, of all sessions. */
    seq = 0;

    /**
     * Keeps what the user's own text asks to load, for the rest of the session.
     * A process that is at work gets it with the next message.
     */
    mention(id: string, text: string) {
        const { mentions } = this.get(id);
        const all = new Set([
            ...mentions,
            ...this.options.hub().mentionsIn(text),
        ]);
        if (all.size > mentions.length)
            this.options.store.updateSession(id, { mentions: [...all] });
    }

    /** Sends a message; one sent during a run reaches the agent mid-run. */
    async send(id: string, message: string): Promise<void> {
        await this.ready(id);
        const session = this.get(id);
        // While the agent waits for an answer, that is what is written.
        const asked = [...this.approvals.values()].find(
            (a) => a.sessionId === id && a.question,
        );
        if (asked) return asked.resolve({ allowed: true, text: message });
        const later = this.parked.get(id) ?? this.resuming.get(id);
        if (later) {
            later.messages.push(message);
            this.keepParked(id);
            this.push(id, {
                type: "queue_update",
                steering: later.messages,
                followUp: [],
            });
            return;
        }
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
            const { agent } = await this.process(session, busy);
            await agent.send(promptOf(id, message));
        } catch (error) {
            // During a run, only this message failed.
            if (!busy) {
                // Nothing would end it: it isn't at work, nor just done.
                this.close(id);
                this.fail(id, (error as Error).message);
            }
            throw error;
        }
    }

    async stop(id: string): Promise<string[]> {
        const later = this.parked.get(id) ?? this.resuming.get(id);
        if (later) {
            this.unpark(id);
            this.close(id);
            this.conversations.delete(id);
            this.push(id, {
                type: "kuma_conversation",
                conversation: this.conversation(id),
            });
            this.options.onChange();
            return later.messages.map(asTyped);
        }
        this.dropApprovals(id);
        const running = this.running.get(id);
        if (!running) return [];
        return (await running.agent.stop()).map(asTyped);
    }

    /** A conversation stays with the program that has it. */
    checkModel(id: string, model: string) {
        const file = this.options.store.session(id)?.piFile;
        if (!file) return;
        const byClaude = file.endsWith(CLAUDE_FILE);
        if (byClaude === (providerOf(model) === "claude")) return;
        throw new Error(
            byClaude
                ? "This session runs on Claude Code: start a new one for another model"
                : "Start a new session to use Claude Code",
        );
    }

    remove(id: string) {
        const beside = this.options.store.sideChat(id);
        if (beside) this.remove(beside.id);
        this.unpark(id);
        this.close(id);
        this.conversations.delete(id);
        this.allowed.delete(id);
        this.batches.delete(id);
        const file = this.options.store.session(id)?.piFile;
        this.options.store.deleteSession(id);
        if (file) rmSync(file, { force: true });
        removeAttachments(id);
        this.options.place().remove(id);
    }

    closeAll() {
        for (const id of [...this.running.keys()]) {
            if (this.options.parkMs !== undefined && this.park(id)) continue;
            this.close(id);
            // Read again from its file next time.
            this.conversations.delete(id);
        }
    }

    // ---- approvals ---------------------------------------------------------

    ask: Ask = async (question) => (await this.pose(question)).allowed;

    askUser: AskUser = async ({
        session,
        title,
        options,
        multiple,
        signal,
    }) => {
        const { allowed, text } = await this.pose({
            session,
            title,
            detail: options.map((o) => `- ${o.label}`).join("\n"),
            // Never remembered for the next one.
            key: randomUUID(),
            question: { options, multiple },
            signal,
        });
        return allowed ? (text ?? "") : null;
    };

    private pose({
        session,
        title,
        detail,
        key,
        first,
        diff,
        question,
        signal,
    }: Question): Promise<Omit<Answer, "mark">> {
        const mark = markOf(question ? "question" : "approval", title, detail);
        const known = this.decide(session.id, key, mark);
        if (known !== null) {
            if (known.allowed)
                this.batch(session.id).granted.push({ ...known, mark });
            return Promise.resolve(known);
        }
        // Cut, it could hide what the user would allow.
        if (detail.length > MAX_DETAIL)
            return Promise.reject(
                new Error(
                    "This is too long for the user to review: do it in smaller parts.",
                ),
            );
        return new Promise((resolve) => {
            const id = randomUUID();
            const finish = (answer: Omit<Answer, "mark">) => {
                if (this.approvals.get(id)?.resolve !== finish) return;
                this.approvals.delete(id);
                if (answer.allowed)
                    this.batch(session.id).granted.push({ ...answer, mark });
                this.pushApprovals(session.id);
                resolve(answer);
            };
            this.approvals.set(id, {
                id,
                sessionId: session.id,
                title,
                detail,
                key,
                mark,
                first: first ?? false,
                ...(diff ? { diff } : {}),
                ...(question ? { question } : {}),
                resolve: finish,
            });
            signal.addEventListener("abort", () => finish({ allowed: false }));
            this.pushApprovals(session.id);
            this.options.onAttention(this.shown(session), title);
        });
    }

    answer(id: string, answer: "once" | "session" | "deny") {
        const approval = this.approvals.get(id);
        if (!approval) return;
        if (answer === "session" && !approval.question) {
            const keys = this.allowed.get(approval.sessionId) ?? new Set();
            this.allowed.set(approval.sessionId, keys.add(approval.key));
            // The same question may be waiting more than once.
            for (const other of [...this.approvals.values()])
                if (
                    other.sessionId === approval.sessionId &&
                    other.key === approval.key
                )
                    other.resolve({ allowed: true });
            return;
        }
        approval.resolve({ allowed: answer === "once" && !approval.question });
    }

    answerQuestion(id: string, text: string) {
        const asked = this.approvals.get(id);
        if (asked?.question && text.trim())
            asked.resolve({ allowed: true, text: text.trim() });
    }

    private dropApprovals(sessionId: string) {
        for (const approval of [...this.approvals.values()])
            if (approval.sessionId === sessionId)
                approval.resolve({ allowed: false });
    }

    /** The answer to a question that needn't be asked, or null. */
    private decide(
        id: string,
        key: string,
        mark: string,
    ): Omit<Answer, "mark"> | null {
        const answers = this.decided.get(id);
        const index = answers?.findIndex((a) => a.mark === mark) ?? -1;
        // Each is for one call.
        if (index >= 0) return answers!.splice(index, 1)[0]!;
        return this.allowed.get(id)?.has(key) ? { allowed: true } : null;
    }

    private batch(id: string): Batch {
        const known = this.batches.get(id);
        if (known) return known;
        const batch = { granted: [], finished: {} };
        this.batches.set(id, batch);
        return batch;
    }

    private pushApprovals(sessionId: string) {
        this.parkLater(sessionId, this.options.parkMs);
        const approvals = [...this.approvals.values()]
            .filter((a) => a.sessionId === sessionId)
            .map(
                ({
                    key: _,
                    mark: __,
                    first: ___,
                    resolve: ____,
                    ...approval
                }) => approval,
            );
        this.push(sessionId, { type: "kuma_approvals", approvals });
        const status = this.status(sessionId);
        if (approvals.length > 0 && status === "running")
            this.push(sessionId, { type: "kuma_status", status: "waiting" });
        if (approvals.length === 0 && status === "waiting")
            this.push(sessionId, { type: "kuma_status", status: "running" });
        this.options.onChange();
    }

    // ---- waiting without a process ------------------------------------------

    private parkLater(id: string, ms: number | undefined) {
        clearTimeout(this.parkTimers.get(id));
        this.parkTimers.delete(id);
        const waits = [...this.approvals.values()].some(
            (a) => a.sessionId === id,
        );
        if (ms === undefined || !waits || !this.running.has(id)) return;
        this.parkTimers.set(
            id,
            setTimeout(() => {
                if (!this.park(id))
                    this.parkLater(id, Math.min(ms, PARK_RETRY_MS));
            }, ms).unref(),
        );
    }

    /** Stops a process that only waits. False: it does something else too. */
    private park(id: string): boolean {
        const waiting = [...this.approvals.values()].filter(
            (a) => a.sessionId === id,
        );
        const conversation = this.conversation(id);
        const { granted, finished } = this.batch(id);
        const last = conversation.items.findLast((i) => i.type === "assistant");
        const open = (last?.blocks ?? []).flatMap((b) =>
            b.type === "tool" && !finished[b.id] ? [b] : [],
        );
        const working = open.filter((b) => b.status === "running").length;
        if (
            waiting.length === 0 ||
            open.length === 0 ||
            !this.get(id).piFile ||
            (working > waiting.length && !waiting.some((a) => a.first))
        )
            return false;
        this.parked.set(id, {
            approvals: waiting.map(
                ({ sessionId: _, first: __, resolve: ___, ...asked }) => asked,
            ),
            answers: [...granted],
            finished,
            call: open[0]!.id,
            messages: [...conversation.queued],
        });
        this.keepParked(id);
        this.awaitParked(id);
        this.close(id);
        return true;
    }

    /** At start: those that were waiting when Kuma stopped. */
    restore() {
        for (const { id, piFile, parked } of this.options.store.sessions()) {
            if (!parked) continue;
            try {
                const state = JSON.parse(parked) as Parked;
                this.conversations.set(
                    id,
                    parkedConversation(
                        readFileSync(piFile!, "utf8"),
                        id,
                        state,
                    ),
                );
                this.parked.set(id, state);
                this.awaitParked(id);
                // All were answered, and Kuma stopped before going on.
                if (state.approvals.length === 0) void this.resume(id);
            } catch {
                this.options.store.updateSession(id, { parked: null });
            }
        }
    }

    private keepParked(id: string) {
        const parked = this.parked.get(id);
        if (parked)
            this.options.store.updateSession(id, {
                parked: JSON.stringify(parked),
            });
    }

    /** Its questions are now answered here, not in a process. */
    private awaitParked(id: string) {
        const parked = this.parked.get(id)!;
        for (const asked of parked.approvals)
            this.approvals.set(asked.id, {
                ...asked,
                sessionId: id,
                first: true,
                resolve: (answer) => {
                    this.approvals.delete(asked.id);
                    parked.approvals = parked.approvals.filter(
                        (a) => a.id !== asked.id,
                    );
                    parked.answers.push({ ...answer, mark: asked.mark });
                    this.keepParked(id);
                    this.pushApprovals(id);
                    if (parked.approvals.length === 0) void this.resume(id);
                },
            });
    }

    /** Forgets that it waits, without answering. */
    private unpark(id: string) {
        this.resuming.delete(id);
        this.decided.delete(id);
        if (!this.parked.delete(id)) return;
        for (const approval of [...this.approvals.values()])
            if (approval.sessionId === id) this.approvals.delete(approval.id);
        this.options.store.updateSession(id, { parked: null });
    }

    private async resume(id: string) {
        const parked = this.parked.get(id)!;
        const going = {
            calls: null as Json[] | null,
            messages: parked.messages,
        };
        this.resuming.set(id, going);
        const isStopped = () => this.resuming.get(id) !== going;
        try {
            await this.options.place().ended?.(id);
            if (isStopped()) return;
            const { piFile } = this.get(id);
            const { lines, calls } = takeBack(
                readFileSync(piFile!, "utf8"),
                parked,
            );
            appendFileSync(piFile!, lines);
            going.calls = calls;
            this.decided.set(id, parked.answers);
            this.parked.delete(id);
            this.options.store.updateSession(id, { parked: null });
            const { agent } = await this.process(this.get(id), false);
            if (isStopped()) return;
            this.push(id, {
                type: "kuma_conversation",
                conversation: {
                    ...conversationFromSession(readFileSync(piFile!, "utf8")),
                    status: "running",
                    queued: going.messages,
                },
            });
            await agent.send({ text: `/${RESUME_COMMAND}`, images: [] });
        } catch (error) {
            if (isStopped()) return;
            this.unpark(id);
            this.fail(id, (error as Error).message);
        }
    }

    /** The calls that a session was stopped before, once, for its next answer. */
    replay(
        id: string,
        body: Record<string, unknown>,
        format: AnswerFormat,
    ): string | null {
        const going = this.resuming.get(id);
        const messages = (body.messages ?? body.input ?? body.contents) as
            | unknown[]
            | undefined;
        // Pi may first have the conversation summarized.
        if (
            !going?.calls ||
            !JSON.stringify(messages?.at(-1) ?? "").includes(RESUME_TEXT)
        )
            return null;
        this.resuming.delete(id);
        for (const message of going.messages)
            void this.running
                .get(id)
                ?.agent.send(promptOf(id, message))
                .catch(() => undefined);
        return answerWith(going.calls, format);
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
            if (
                !current.agent.spent &&
                (busy || current.signature === this.signature(session))
            )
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
        const { hub } = this.options;
        const profile = hub().profile(session);
        return JSON.stringify([
            session.model ?? this.options.defaultModel(),
            profile,
            this.grantedSkills(session).map((s) => [s.name, s.description]),
            hub().piTools(profile),
            hub().agentTools(session).tools,
            hub().apps(profile),
            hub().unloaded(profile),
            // It is told again what was said, once the session went on.
            this.beside(session),
        ]);
    }

    private grantedSkills(session: StoredSession) {
        const profile = this.options.hub().profile(session);
        return this.options.skills
            .list()
            .filter((s) => hasSkill(profile, s.name));
    }

    private async start(session: StoredSession): Promise<Running> {
        const model = session.model ?? this.options.defaultModel();
        this.checkModel(session.id, model);
        return providerOf(model) === "claude"
            ? this.startClaude(session, model)
            : this.startPi(session, model);
    }

    private async startClaude(
        session: StoredSession,
        model: string,
    ): Promise<Running> {
        const { store, hub, bridge } = this.options;
        const program = findClaude();
        if (!program) throw new Error("Claude Code isn't installed");
        const folder = this.folder(session);
        if (!existsSync(folder)) throw new Error(`Folder not found: ${folder}`);
        const profile = hub().profile(session);
        const file =
            session.piFile ?? join(paths.sessions, session.id + CLAUDE_FILE);
        // The default model may change: this conversation can't follow it.
        store.updateSession(session.id, { piFile: file, model });

        const signature = this.signature({ ...session, model });
        const token = randomBytes(32).toString("base64url");
        bridge().admit(token, session.id);
        try {
            const instructions = session.folder
                ? await projectInstructions(folder)
                : "";
            const agent: ClaudeProcess = await ClaudeProcess.start(
                {
                    program,
                    cwd: folder,
                    record: new ClaudeRecord(file),
                    model,
                    systemPrompt: [
                        systemPrompt({
                            profile,
                            skills: this.grantedSkills(session),
                            memories: profile.memory
                                ? store.memories(profile.id)
                                : [],
                            triggered: session.kind !== "session",
                            apps: hub().apps(profile),
                            unloaded: hub().unloaded(profile),
                            search: false,
                            beside: this.beside(session),
                        }),
                        `The session's folder is ${folder}. Today is ${new Date().toDateString()}.`,
                        instructions,
                    ]
                        .filter(Boolean)
                        .join("\n\n"),
                    toolsUrl: `${this.options.place().bridgeUrl()}/mcp`,
                    token,
                },
                {
                    onEvent: (event) => this.onAgentEvent(session.id, event),
                    onExit: (reason) =>
                        this.onExit(session.id, agent, token, reason),
                },
            );
            const running = { agent, token, signature, idleTimer: null };
            this.running.set(session.id, running);
            return running;
        } catch (error) {
            bridge().revoke(token);
            throw error;
        }
    }

    private onExit(
        id: string,
        agent: AgentProcess,
        token: string,
        reason: string,
    ) {
        this.options.bridge().revoke(token);
        const running = this.running.get(id);
        if (running?.agent !== agent) return;
        if (running.idleTimer) clearTimeout(running.idleTimer);
        this.running.delete(id);
        this.dropApprovals(id);
        if (this.status(id) !== "idle") this.fail(id, reason);
    }

    private async startPi(
        session: StoredSession,
        model: string,
    ): Promise<Running> {
        const { store, hub, bridge } = this.options;
        const place = this.options.place();
        const profile = hub().profile(session);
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
            KUMA_BRIDGE_URL: place.bridgeUrl(),
            PI_OFFLINE: "1",
            ...place.env(session),
        };
        const secrets = {
            KUMA_BRIDGE_TOKEN: token,
            // What Pi sends the bridge as OpenRouter's key.
            OPENROUTER_API_KEY: token,
        };

        const signature = this.signature(session);
        const pi: PiProcess = new PiProcess(
            (handlers) =>
                place.launch(
                    session,
                    {
                        cwd: this.folder(session),
                        env,
                        secrets,
                        token,
                        args: [
                            "--mode",
                            "rpc",
                            "--agent-dir",
                            place.pi,
                            "--session-dir",
                            place.sessions,
                            "--session-id",
                            session.id,
                            "--provider",
                            providerOf(model),
                            "--model",
                            model,
                            "--no-extensions",
                            "--extension",
                            place.extension,
                            ...(search
                                ? ["--extension", "builtin:tool-search"]
                                : []),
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
                                apps: hub().apps(profile),
                                unloaded: hub().unloaded(profile),
                                search,
                                beside: this.beside(session),
                            }),
                            ...(tools.length > 0
                                ? ["--tools", tools.join(",")]
                                : ["--no-tools"]),
                        ],
                    },
                    handlers,
                ),
            {
                onEvent: (event) => {
                    // What a closed one still says is of no use.
                    if (this.running.get(session.id)?.agent === pi)
                        this.onAgentEvent(session.id, event);
                },
                onExit: (reason) => this.onExit(session.id, pi, token, reason),
            },
        );
        const running: Running = {
            agent: pi,
            token,
            signature,
            idleTimer: null,
        };
        this.running.set(session.id, running);
        const state = await pi.request<{ sessionFile?: string }>({
            type: "get_state",
        });
        if (state.sessionFile)
            store.updateSession(session.id, {
                piFile: place.sessionFile(state.sessionFile, session.id),
            });
        return running;
    }

    private close(id: string) {
        const running = this.running.get(id);
        if (!running) return;
        this.running.delete(id);
        clearTimeout(this.parkTimers.get(id));
        this.parkTimers.delete(id);
        if (running.idleTimer) clearTimeout(running.idleTimer);
        this.options.bridge().revoke(running.token);
        // Those of a parked session are still to be answered.
        if (!this.parked.has(id)) this.dropApprovals(id);
        running.agent.kill();
    }

    /** What a message of a model used. A failed one may have used some too. */
    private count({ provider, usage }: Record<string, any>) {
        const input =
            (usage?.input ?? 0) +
            (usage?.cacheRead ?? 0) +
            (usage?.cacheWrite ?? 0);
        const output = usage?.output ?? 0;
        if (input + output > 0 && PROVIDERS.includes(provider as Provider))
            this.options.store.countTokens(provider as Provider, {
                input,
                output,
            });
    }

    private onAgentEvent(id: string, event: Record<string, any>) {
        const session = this.options.store.session(id);
        if (!session) return;
        if (event.type === "message_end") {
            const { role, content } = event.message as {
                role: string;
                content: unknown;
            };
            if (role === "assistant") {
                this.batches.delete(id);
                this.count(event.message as Record<string, any>);
            }
            // The calls are over, and with them what was answered about them.
            if (role === "toolResult") this.decided.delete(id);
            const text = splitFiles(textOf(content)).text.trim();
            if (text && (role === "user" || role === "assistant"))
                this.options.store.addMessage(id, text);
        }
        if (event.type === "tool_execution_end")
            this.batch(id).finished[String(event.toolCallId)] = {
                content: event.result?.content ?? [],
                isError: Boolean(event.isError),
            };
        if (isShown(event)) this.push(id, event as ConversationEvent);
        if (event.type !== "agent_settled") return;
        this.options.onUsage();
        this.decided.delete(id);

        const last = this.conversation(id).items.at(-1);
        const error =
            last?.type === "assistant" && last.error && !event.aborted
                ? last.error
                : null;
        if (error && /\/login|authenticat/i.test(error))
            this.options.onSignedOut();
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
        if (!event.aborted && !session.parentId)
            this.options.onAttention(session, error ? "Failed" : "Done");
        const running = this.running.get(id);
        if (running)
            running.idleTimer = setTimeout(() => {
                this.close(id);
                this.conversations.delete(id);
                this.options.onChange();
            }, this.options.keepWarmMs ?? KEEP_WARM_MS);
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
        this.options.onEvent(id, event, ++this.seq);
    }

    private get(id: string): StoredSession {
        const session = this.options.store.session(id);
        if (!session) throw new Error("This session was deleted");
        return session;
    }
}
