/**
 * Kuma without its window: what the app runs on this computer, and what the
 * server runs for the sessions in sandboxes.
 */
import type { ConversationEvent } from "#shared/conversation";
import { transcriptOf } from "#shared/conversation";
import type { Provider } from "#shared/models";
import { FREE_ROUTER, providerOf, PROVIDERS } from "#shared/models";
import type { Topic } from "#shared/types";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { Bridge } from "./bridge";
import { ChatGptAccount } from "./chatgpt-account";
import { ClaudeAccount } from "./claude-account";
import { serveTools } from "./claude-tools";
import type { Pages } from "./connectors/browser";
import { ConnectorHub } from "./connectors/hub";
import { GeminiAccount } from "./gemini-account";
import { GroqAccount, groqRequest } from "./groq-account";
import { OpenRouterAccount } from "./openrouter-account";
import { paths } from "./paths";
import type { Place } from "./place";
import type { AccountOptions } from "./provider-account";
import { Sessions } from "./sessions";
import { Skills } from "./skills";
import type { Cipher, StoredSession } from "./store";
import { Store } from "./store";
import { Triggers } from "./triggers";

export interface CoreOptions {
    cipher: Cipher;
    urls: {
        openrouter: string;
        /** Gemini's API, with its version. */
        gemini: string;
        groq: string;
        chatgpt: { auth: string; api: string };
    };
    /** Sessions run in sandboxes of their own, away from Kuma. */
    sandboxes: boolean;
    /** Brings back a conversation that is only online. */
    fetchSession?: (id: string) => Promise<void>;
    /** The browser panels of the sessions. */
    pages: Pages;
    openExternal: (url: string) => Promise<void>;
    changed: (...topics: Topic[]) => void;
    onEvent: (sessionId: string, event: ConversationEvent, seq: number) => void;
    /** A session finished, failed or needs an answer. */
    onAttention: (session: StoredSession, message: string) => void;
    place: (parts: {
        /** Where this process answers Pi. */
        bridgeUrl: () => string;
        hub: () => ConnectorHub;
        /** Pi's configuration, for a bridge at `baseUrl`. */
        piFiles: (baseUrl: string) => Record<string, string>;
    }) => Place;
    keepWarmMs?: number;
    parkMs?: number;
    /** Where webhooks are called, when they are. */
    webhooks?: string;
}

export const createCore = async (options: CoreOptions) => {
    const { changed } = options;
    const store = new Store(paths.db, options.cipher);
    const skills = new Skills(paths.skills);
    let bridgeUrl = "";
    let startWaiting = () => {};

    const sessions: Sessions = new Sessions({
        store,
        skills,
        bridge: () => bridge,
        hub: () => hub,
        place: () => place,
        keepWarmMs: options.keepWarmMs,
        parkMs: options.parkMs,
        fetch: options.fetchSession,
        defaultModel: () => defaultModel(),
        onSignedOut: () => void claude.check(),
        onUsage: () => changed("usage"),
        onEvent: options.onEvent,
        onChange: () => {
            changed("sessions");
            // One that ended makes room for a call that waits.
            startWaiting();
        },
        onAttention: options.onAttention,
    });

    const hub: ConnectorHub = new ConnectorHub(
        store,
        skills,
        (question) => sessions.ask(question),
        (topic) =>
            topic === "localTools"
                ? changed("localTools", "connectors")
                : changed(topic),
        {
            ...options,
            askUser: (question) => sessions.askUser(question),
            readFile: (session, path) => place.readFile(session, path),
            transcript: async ({ id }) => {
                await sessions.ready(id);
                return transcriptOf(sessions.conversation(id), {
                    max: Infinity,
                    results: true,
                });
            },
        },
    );

    /** Read by each Pi process when it starts. */
    const piFiles = (baseUrl: string) => ({
        "models.json": JSON.stringify({
            providers: {
                openrouter: {
                    baseUrl: `${baseUrl}/openrouter`,
                    models: openrouter.known(),
                },
                chatgpt: {
                    baseUrl: `${baseUrl}/chatgpt`,
                    api: "openai-responses",
                    apiKey: "$KUMA_BRIDGE_TOKEN",
                    models: chatgpt.known(),
                },
                gemini: {
                    baseUrl: `${baseUrl}/gemini`,
                    api: "google-generative-ai",
                    apiKey: "$KUMA_BRIDGE_TOKEN",
                    models: gemini.known(),
                },
                groq: {
                    baseUrl: `${baseUrl}/groq`,
                    api: "openai-completions",
                    apiKey: "$KUMA_BRIDGE_TOKEN",
                    models: groq.known(),
                },
            },
        }),
        "settings.json": JSON.stringify({
            defaultProjectTrust: "never",
            cacheWarming: "off",
        }),
    });
    const writePiFiles = () => {
        for (const [name, content] of Object.entries(piFiles(bridgeUrl)))
            writeFileSync(join(paths.pi, name), content);
    };
    const place = options.place({
        bridgeUrl: () => bridgeUrl,
        hub: () => hub,
        piFiles,
    });

    const accountOptions: AccountOptions = {
        store,
        open: options.openExternal,
        onChange: () => changed("state"),
        onModels: writePiFiles,
    };
    const openrouter: OpenRouterAccount = new OpenRouterAccount(
        options.urls.openrouter,
        accountOptions,
    );
    const chatgpt: ChatGptAccount = new ChatGptAccount(
        options.urls.chatgpt,
        accountOptions,
    );
    const claude: ClaudeAccount = new ClaudeAccount(store, () =>
        changed("state"),
    );
    const gemini: GeminiAccount = new GeminiAccount(
        options.urls.gemini,
        accountOptions,
    );
    const groq: GroqAccount = new GroqAccount(
        options.urls.groq,
        accountOptions,
    );
    const accounts = { openrouter, chatgpt, claude, gemini, groq };
    /** The one chosen in Settings, or another that can be used now. */
    const defaultModel = () => {
        const chosen = store.setting("model");
        const usable = (provider: Provider) =>
            accounts[provider].state().status === "ready";
        if (chosen && usable(providerOf(chosen))) return chosen;
        const other = PROVIDERS.find(usable);
        return other ? accounts[other].firstModel() : (chosen ?? FREE_ROUTER);
    };

    const context = (sessionId: string, signal: AbortSignal) => {
        const session = store.session(sessionId);
        if (!session) throw new Error("This session was deleted");
        return { session, folder: sessions.folder(session), signal };
    };
    const bridge: Bridge = new Bridge(
        {
            replay: (id, body, format) => sessions.replay(id, body, format),
            openrouterKey: () => openrouter.key(),
            openrouterRequest: (body) => openrouter.withOthers(body),
            openrouterAnswered: (ok) => openrouter.answered(ok),
            openrouterRefused: () => openrouter.refused(),
            geminiKey: () => gemini.key(),
            geminiFailed: (status, body) => gemini.failed(status, body),
            groqKey: () => groq.key(),
            groqRequest,
            groqAnswered: (model, headers) => groq.answered(model, headers),
            groqFailed: (status, body) => groq.failed(status, body),
            chatgptToken: (refused) => chatgpt.token(refused),
            mcp: async (id, request, response, signal) => {
                const own = context(id, signal);
                await serveTools(
                    hub,
                    own,
                    hub.piTools(hub.profile(own.session)),
                    request,
                    response,
                );
            },
            tools: (id) =>
                hub.agentTools(
                    context(id, new AbortController().signal).session,
                ),
            call: async (id, name, args, signal) =>
                hub.call(name, args, context(id, signal)),
            authorize: async (id, name, args, signal) =>
                hub.authorize(name, args, context(id, signal)),
        },
        {
            openrouter: `${options.urls.openrouter}/api/v1`,
            chatgpt: options.urls.chatgpt.api,
            gemini: options.urls.gemini,
            groq: options.urls.groq,
        },
    );
    bridgeUrl = await bridge.start();
    writePiFiles();
    sessions.restore();

    const triggers = new Triggers(
        store,
        (trigger, prompt) => {
            const { id } = store.addSession({
                kind: trigger.kind,
                title: trigger.name,
                folder: trigger.folder,
                profileId: trigger.profileId,
                model: null,
                triggerId: trigger.id,
            });
            changed("sessions");
            // Not in `prompt`: it may hold what a webhook was sent.
            sessions.mention(id, trigger.prompt);
            void sessions.send(id, prompt).catch(() => undefined);
            return id;
        },
        (triggerId) =>
            store
                .sessions()
                .filter((s) => s.triggerId === triggerId)
                .map((s) => sessions.status(s.id)),
        () => changed("triggers"),
        options.webhooks,
    );
    startWaiting = () => triggers.next();

    return {
        store,
        skills,
        sessions,
        hub,
        accounts,
        defaultModel,
        triggers,
        place,
    };
};

export type Core = Awaited<ReturnType<typeof createCore>>;
