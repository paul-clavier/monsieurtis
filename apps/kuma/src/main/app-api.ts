import type { KumaApi } from "#shared/api";
import { MAX_FILE, withFiles } from "#shared/attachments";
import {
    readLocalTools,
    removeLocalTool,
    writeLocalTool,
} from "#shared/local-tools";
import { isBuiltIn } from "#shared/mentions";
import type { Provider } from "#shared/models";
import { PROVIDER_NAMES, PROVIDERS } from "#shared/models";
import { REMOTE_VERSION } from "#shared/remote";
import type { Attachment, RemoteState, Topic } from "#shared/types";
import { NO_USAGE } from "#shared/usage";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, join, resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { keepAttachments } from "./attachments";
import type { Auth } from "./auth";
import { readDiff, readWorkspace } from "./changes";
import type { ConnectorHub } from "./connectors/hub";
import { GOOGLE_CLIENT } from "./connectors/mcp";
import type { KeyAccount } from "./key-account";
import { checkKey, MODAL_TOKEN } from "./keys";
import type { OpenRouterAccount } from "./openrouter-account";
import { paths } from "./paths";
import type { Place } from "./place";
import type { ModelAccount } from "./provider-account";
import type { SessionSync } from "./session-sync";
import type { Sessions } from "./sessions";
import type { Skills } from "./skills";
import type { Store } from "./store";
import { snippetOf } from "./store";
import type { Triggers } from "./triggers";
import type { Updates } from "./updates";

const MAX_STATE = 5 * 1024 * 1024;

/** Where a folder's instructions may be: the first one there is read. */
const INSTRUCTIONS = ["AGENTS.md", "CLAUDE.md"];

const instructionsOf = (folder: string) =>
    INSTRUCTIONS.find((name) => existsSync(join(folder, name)));

const titleOf = (prompt: string) =>
    (prompt.trim().split("\n")[0] ?? "").slice(0, 80) || "New session";

/** "You're using your ChatGPT plan" is said once. */
const WELCOMED = "chatgpt-welcomed";

export interface Desktop {
    pick: (options: {
        properties: (
            | "openFile"
            | "openDirectory"
            | "createDirectory"
            | "multiSelections"
            | "showHiddenFiles"
        )[];
    }) => Promise<string[]>;
    openExternal: (url: string) => Promise<void>;
    /** Asks the user where. */
    save?: (name: string, data: Buffer) => Promise<void>;
    copy?: (text: string) => void;
    trash: (path: string) => Promise<void>;
    /** Selects a file in its folder. */
    reveal?: (path: string) => void;
    terminals?: {
        open: (
            id: string,
            folder: string,
            columns: number,
            rows: number,
        ) => string | Promise<string>;
        write: (id: string, data: string) => void;
        resize: (id: string, columns: number, rows: number) => void;
        close: (id: string) => void;
    };
    /** The pages of the browser panel. */
    browser?: {
        attach: (id: string, page: number) => void;
        close: (id: string) => void;
    };
}

export const createApi = (app: {
    store: Store;
    auth: Pick<Auth, "user" | "error" | "signIn" | "signOut">;
    noAuth: boolean;
    skills: Skills;
    sessions: Sessions;
    hub: ConnectorHub;
    triggers: Triggers;
    accounts: Record<Provider, ModelAccount> & {
        openrouter: Pick<OpenRouterAccount, "key" | "useKey">;
        gemini: Pick<KeyAccount, "key" | "useKey">;
        groq: Pick<KeyAccount, "key" | "useKey">;
    };
    defaultModel: () => string;
    place: Pick<Place, "attachment" | "deliver" | "readFile" | "away">;
    remote?: () => RemoteState;
    clockError?: () => string | null;
    linkToken?: string | null;
    /** What only an app with a window can do. */
    desktop: Desktop;
    sync?: SessionSync;
    updates?: Pick<Updates, "state" | "check" | "download" | "restart">;
    changed: (...topics: Topic[]) => void;
}): KumaApi => {
    const { accounts, store, auth, skills, sessions, hub, triggers, changed } =
        app;

    const { pick } = app.desktop;

    const sessionOf = (id: string) => {
        const session = store.session(id);
        if (!session) throw new Error("This session isn't on this computer");
        return session;
    };
    const folderOf = (id: string): string => sessions.folder(sessionOf(id));

    /** A message, with where its files are kept. */
    const given = (id: string, text: string, files: Attachment[]) => {
        const names = keepAttachments(id, files);
        if (names.length > 0) app.place.deliver?.(id);
        return withFiles(
            text,
            names.map((name) => app.place.attachment(id, name)),
        );
    };

    return {
        getState: () => ({
            user: app.noAuth ? { email: null, name: "Local" } : auth.user(),
            authError: auth.error,
            accounts: {
                openrouter: accounts.openrouter.state(),
                chatgpt: accounts.chatgpt.state(),
                claude: accounts.claude.state(),
                gemini: accounts.gemini.state(),
                groq: accounts.groq.state(),
            },
            keys: {
                openrouter: accounts.openrouter.key() !== null,
                gemini: accounts.gemini.key() !== null,
                groq: accounts.groq.key() !== null,
                modal: store.secret(MODAL_TOKEN) !== null,
                google: store.secret(GOOGLE_CLIENT) !== null,
            },
            model: app.defaultModel(),
            welcomeChatGpt:
                accounts.chatgpt.state().status === "ready" &&
                !store.setting(WELCOMED),
            remote: app.remote?.() ?? {
                status: "none",
                error: null,
                providers: [],
                model: "",
                chatgpt: { status: "none", error: null },
            },
            release: app.updates?.state() ?? null,
            sync: app.sync?.state() ?? null,
            home: homedir(),
            version: REMOTE_VERSION,
            clockError: app.clockError?.() ?? null,
            linkToken: app.linkToken ?? null,
        }),
        signIn: () => auth.signIn(),
        signOut: () => auth.signOut(),
        signInTo: (provider) => accounts[provider].signIn(),
        cancelSignInTo: (provider) => accounts[provider].cancel(),
        signOutOf: (provider) => accounts[provider].signOut(),
        chatGptWelcomed: () => {
            store.setSetting(WELCOMED, "1");
            changed("state");
        },
        setModel: (model) => {
            store.setSetting("model", model);
            changed("state");
        },
        checkUpdate: async () => (await app.updates?.check()) ?? null,
        downloadUpdate: async () => app.updates?.download(),
        restartToUpdate: () => app.updates?.restart(),
        saveKey: async (name, input) => {
            const key = checkKey(name, input);
            if (name === "openrouter" || name === "gemini" || name === "groq")
                await accounts[name].useKey(key.secret);
            else
                store.setSecret(
                    name === "modal" ? MODAL_TOKEN : GOOGLE_CLIENT,
                    JSON.stringify(key),
                );
            changed("state", "connectors", "usage");
        },
        removeKey: (name) => {
            if (name === "openrouter" || name === "gemini" || name === "groq")
                accounts[name].signOut();
            else
                store.setSecret(
                    name === "modal" ? MODAL_TOKEN : GOOGLE_CLIENT,
                    null,
                );
            changed("state", "connectors", "usage");
        },
        turnOnSync: async (recoveryKey) =>
            (await app.sync?.turnOn(recoveryKey)) ?? true,
        turnOffSync: async (deleteCopies) =>
            app.sync?.turnOff({ deleteCopies }),
        syncNow: async () => app.sync?.run(),
        copyRecoveryKey: () => {
            const key = app.sync?.recoveryKey();
            if (key) app.desktop.copy?.(key);
        },
        // The app on a computer answers these (`remote.ts`).
        deployRemote: () => Promise.reject(new Error("Not available")),
        connectRemoteChatGpt: () => Promise.reject(new Error("Not available")),
        cancelRemoteChatGpt: () => undefined,
        disconnectRemoteChatGpt: () =>
            Promise.reject(new Error("Not available")),
        deleteRemote: () => Promise.reject(new Error("Not available")),
        getRemoteUsage: () => Promise.resolve(null),
        getUsage: async (provider, model) => {
            const { limits, facts, error } = await accounts[provider]
                .usage(model)
                .then(
                    (usage) => ({ ...usage, error: null }),
                    () => ({
                        ...NO_USAGE,
                        error: `${PROVIDER_NAMES[provider]} didn't give its limits`,
                    }),
                );
            return {
                limits,
                facts,
                error,
                today: store.tokens(provider, 1),
                month: store.tokens(provider, 30),
            };
        },
        listModels: async () =>
            (
                await Promise.all(
                    PROVIDERS.map((provider) =>
                        accounts[provider].state().status === "ready"
                            ? accounts[provider].models()
                            : [],
                    ),
                )
            ).flat(),

        pickFolder: async () =>
            (
                await pick({ properties: ["openDirectory", "createDirectory"] })
            )[0] ?? null,
        pickFiles: async () => {
            const files: Attachment[] = [];
            const large: string[] = [];
            for (const path of await pick({
                properties: ["openFile", "multiSelections"],
            }))
                if ((await stat(path)).size > MAX_FILE) large.push(path);
                else
                    files.push({
                        name: basename(path),
                        data: (await readFile(path)).toString("base64"),
                    });
            return { files, large };
        },
        saveFile: async (name, data, encoding) =>
            app.desktop.save?.(basename(name), Buffer.from(data, encoding)),
        openExternal: async (url) => {
            if (/^(https?|mailto):/i.test(url))
                await app.desktop.openExternal(url);
        },

        listSessions: () => sessions.list(),
        createSession: async ({ prompt, files = [], ...input }) => {
            const { id } = store.addSession({
                ...input,
                kind: "session",
                title: titleOf(prompt || (files[0]?.name ?? "")),
                triggerId: null,
            });
            changed("sessions");
            sessions.mention(id, prompt);
            // A failure shows in the session itself.
            void sessions
                .send(id, given(id, prompt, files))
                .catch(() => undefined);
            return id;
        },
        updateSession: (id, change) => {
            // Listed one by one: the window doesn't get to set anything else.
            const { title, favorite, groupId, profileId, model, unread } =
                change;
            if (model) sessions.checkModel(id, model);
            store.updateSession(id, {
                title,
                favorite,
                groupId,
                profileId,
                model,
                unread,
            });
            changed("sessions");
        },
        deleteSession: async (id) => {
            app.desktop.browser?.close(id);
            app.desktop.terminals?.close(id);
            sessions.remove(id);
            changed("sessions", "artefacts");
        },
        openSession: async (id) => {
            await sessions.ready(id);
            return { ...sessions.conversation(id), seq: sessions.seq };
        },
        sendMessage: async (id, text, files = []) => {
            sessions.mention(id, text);
            await sessions.send(id, given(id, text, files));
        },
        stopSession: (id) => sessions.stop(id),
        answerApproval: (id, answer) => sessions.answer(id, answer),
        answerQuestion: (id, text) => sessions.answerQuestion(id, text),
        search: (query) =>
            store.searchSessions(query).map(({ session, text }) => ({
                sessionId: session.id,
                title: session.title,
                updatedAt: session.updatedAt,
                snippet: snippetOf(text, query),
            })),

        readWorkspace: async (id) => {
            if (app.place.away) return app.place.away.workspace(sessionOf(id));
            const folder = folderOf(id);
            // An empty folder of its own has nothing to compare.
            const own = store.session(id)?.folder === null;
            const name = own ? undefined : instructionsOf(folder);
            return {
                ...(own
                    ? { branch: null, files: null }
                    : await readWorkspace(hub.cli.look, folder)),
                instructions: name
                    ? {
                          name,
                          content: readFileSync(join(folder, name), "utf8"),
                      }
                    : null,
            };
        },
        readDiff: async (id, path) =>
            app.place.away
                ? app.place.away.diff(sessionOf(id), path)
                : readDiff(hub.cli.look, folderOf(id), path),
        readSessionFile: async (id, path) =>
            (await app.place.readFile(sessionOf(id), path)).toString("base64"),
        saveInstructions: (id, content) => {
            const folder = folderOf(id);
            writeFileSync(
                join(folder, instructionsOf(folder) ?? INSTRUCTIONS[0]!),
                content,
            );
        },
        reveal: (id, path = ".") =>
            app.desktop.reveal?.(resolve(folderOf(id), path)),

        openSideChat: (id) => sessions.openSideChat(id),
        clearSideChat: (id) => sessions.clearSideChat(id),
        openTerminal: async (id, columns, rows) => {
            const session = store.session(id);
            if (!session || !app.desktop.terminals)
                throw new Error("This session has no terminal here");
            return app.desktop.terminals.open(
                id,
                sessions.folder(session),
                columns,
                rows,
            );
        },
        writeTerminal: (id, data) => app.desktop.terminals?.write(id, data),
        resizeTerminal: (id, columns, rows) =>
            app.desktop.terminals?.resize(id, columns, rows),

        listGroups: () => store.groups(),
        createGroup: (name, parentId) => {
            const id = store.addGroup(name, parentId);
            changed("groups");
            return id;
        },
        updateGroup: (id, { name, parentId, collapsed }) => {
            store.updateGroup(id, { name, parentId, collapsed });
            changed("groups");
        },
        deleteGroup: (id) => {
            store.deleteGroup(id);
            changed("groups", "sessions");
        },

        listProfiles: () => store.profiles(),
        saveProfile: (input) => {
            if (input.id) {
                const { id, isDefault: _, ...before } = store.profile(input.id);
                const { id: __, ...after } = input;
                // Not in the same order: as what they mean.
                if (id === input.id && !isDeepStrictEqual(before, after))
                    store.addVersion("profile", id, before);
            }
            const id = store.saveProfile(input);
            changed("profiles");
            return id;
        },
        deleteProfile: (id) => {
            if (isBuiltIn(id)) throw new Error("This profile comes with Kuma");
            store.deleteProfile(id);
            store.moveVersions("profile", id, null);
            changed("profiles", "sessions", "triggers");
        },
        listProfileVersions: (id) => store.versions("profile", id),
        listMemories: (profileId) => store.memories(profileId),
        deleteMemory: (id) => {
            store.deleteMemory(id);
            changed("memories");
        },

        listConnectors: async () => hub.list(),
        addMcpConnector: (input) => {
            hub.checkName(input.name);
            if (input.config.transport === "http") {
                const url = new URL(input.config.url);
                const local = ["localhost", "127.0.0.1"].includes(url.hostname);
                if (url.protocol !== "https:" && !local)
                    throw new Error("Use an https address");
            }
            return hub.mcp.add(input);
        },
        hasGoogleClient: () => hub.mcp.hasGoogleClient(),
        listRepositories: (id) => hub.cli.repositories(id),
        addCliConnector: (input) => {
            hub.checkName(input.name);
            return hub.cli.addCustom(input);
        },
        startGithubSignIn: () => hub.cli.startGithub(),
        finishGithubSignIn: () => hub.cli.finishGithub(),
        cancelGithubSignIn: () => hub.cli.cancelGithub(),
        pickKubeconfig: async () => {
            const [file] = await pick({
                properties: ["openFile", "showHiddenFiles"],
            });
            if (!file) return null;
            if ((await stat(file)).size > 1024 * 1024)
                throw new Error("This isn't a kubeconfig");
            return readFile(file, "utf8");
        },
        listKubeContexts: (kubeconfig) => hub.cli.listContexts(kubeconfig),
        addKubernetesConnector: async (input) => {
            hub.checkName(input.name.trim() || input.context);
            return hub.cli.addKubernetes(input);
        },
        connectConnector: (id) => hub.mcp.reconnect(id),
        cancelConnect: (id) => hub.mcp.cancelSignIn(id),
        renameConnector: (id, name) => hub.rename(id, name),
        removeConnector: (id) => hub.remove(id),

        attachBrowser: (id, page) => app.desktop.browser?.attach(id, page),

        listLocalTools: () => readLocalTools(paths.tools),
        saveLocalTool: (tool) => {
            writeLocalTool(paths.tools, tool);
            changed("localTools", "connectors");
        },
        deleteLocalTool: (name) => {
            removeLocalTool(paths.tools, name);
            changed("localTools", "connectors");
        },

        listSkills: () => skills.list(),
        saveSkill: (skill, previousName) => {
            const before = previousName ? skills.read(previousName) : null;
            skills.save(skill, previousName);
            if (before && previousName !== skill.name)
                store.moveVersions("skill", before.name, skill.name);
            if (before && !isDeepStrictEqual(before, skills.read(skill.name)))
                store.addVersion("skill", skill.name, before);
            changed("skills");
        },
        listSkillVersions: (name) => store.versions("skill", name),
        deleteSkill: async (name) => {
            await app.desktop.trash(skills.path(name));
            store.moveVersions("skill", name, null);
            changed("skills");
        },
        importSkills: async () => {
            const [folder] = await pick({ properties: ["openDirectory"] });
            if (!folder) return [];
            const imported = skills.import(folder);
            changed("skills");
            return imported;
        },

        listArtefacts: () => store.artefacts(),
        renameArtefact: (id, title) => {
            store.updateArtefact(id, { title, renamed: 1 });
            changed("artefacts");
        },
        deleteArtefact: (id) => {
            store.deleteArtefact(id);
            changed("artefacts");
        },
        readArtefact: (id) => {
            const found = store.artefact(id);
            return found && { kind: found.kind, content: found.html };
        },
        getArtefactState: (id) => store.artefact(id)?.state ?? null,
        setArtefactState: (id, state) => {
            if (state.length > MAX_STATE) throw new Error("Too much data");
            JSON.parse(state);
            store.updateArtefact(id, { state });
        },
        listArtefactGroups: () => store.artefactGroups(),
        createArtefactGroup: (name) => {
            const id = store.addArtefactGroup(name);
            changed("artefacts");
            return id;
        },
        updateArtefactGroup: (id, { name, collapsed }) => {
            store.updateArtefactGroup(id, { name, collapsed });
            changed("artefacts");
        },
        deleteArtefactGroup: (id) => {
            store.deleteArtefactGroup(id);
            changed("artefacts");
        },
        moveArtefact: (id, groupId) => {
            store.moveArtefact(id, groupId);
            changed("artefacts");
        },

        listTriggers: () => triggers.list(),
        saveTrigger: (input) => triggers.save(input),
        deleteTrigger: (id) => {
            store.deleteTrigger(id);
            changed("triggers");
        },
        runTrigger: async (id) => triggers.run(id),
    };
};
