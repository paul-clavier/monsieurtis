import type { KumaApi } from "#shared/api";
import {
    readLocalTools,
    removeLocalTool,
    writeLocalTool,
} from "#shared/local-tools";
import type { Provider } from "#shared/models";
import { PROVIDERS } from "#shared/models";
import { REMOTE_VERSION } from "#shared/remote";
import type { RemoteState, Topic } from "#shared/types";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import type { Auth } from "./auth";
import { readDiff, readWorkspace } from "./changes";
import type { ConnectorHub } from "./connectors/hub";
import { MCP_CATALOG } from "./connectors/mcp";
import { paths } from "./paths";
import type { ModelAccount } from "./provider-account";
import type { Sessions } from "./sessions";
import type { Skills } from "./skills";
import type { Store } from "./store";
import type { Triggers } from "./triggers";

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
    trash: (path: string) => Promise<void>;
    /** Selects a file in its folder. */
    reveal?: (path: string) => void;
    terminals?: {
        open: (
            id: string,
            folder: string,
            columns: number,
            rows: number,
        ) => string;
        write: (id: string, data: string) => void;
        resize: (id: string, columns: number, rows: number) => void;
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
    accounts: Record<Provider, ModelAccount>;
    defaultModel: () => string;
    remote?: () => RemoteState;
    clockError?: () => string | null;
    /** What only an app with a window can do. */
    desktop: Desktop;
    changed: (...topics: Topic[]) => void;
}): KumaApi => {
    const { accounts, store, auth, skills, sessions, hub, triggers, changed } =
        app;

    const { pick } = app.desktop;

    const folderOf = (id: string): string => {
        const session = store.session(id);
        if (!session) throw new Error("This session isn't on this computer");
        return sessions.folder(session);
    };

    return {
        getState: () => ({
            user: app.noAuth ? { email: null, name: "Local" } : auth.user(),
            authError: auth.error,
            accounts: {
                openrouter: accounts.openrouter.state(),
                chatgpt: accounts.chatgpt.state(),
                claude: accounts.claude.state(),
            },
            model: app.defaultModel(),
            welcomeChatGpt:
                accounts.chatgpt.state().status === "ready" &&
                !store.setting(WELCOMED),
            remote: app.remote?.() ?? { status: "none", error: null },
            home: homedir(),
            version: REMOTE_VERSION,
            clockError: app.clockError?.() ?? null,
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
        // The app on a computer answers these (`remote.ts`).
        deployRemote: () => Promise.reject(new Error("Not available")),
        deleteRemote: () => Promise.reject(new Error("Not available")),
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
        pickFiles: () => pick({ properties: ["openFile", "multiSelections"] }),
        openExternal: async (url) => {
            if (/^(https?|mailto):/i.test(url))
                await app.desktop.openExternal(url);
        },

        listSessions: () => sessions.list(),
        createSession: async ({ prompt, ...input }) => {
            const { id } = store.addSession({
                ...input,
                kind: "session",
                title: titleOf(prompt),
                triggerId: null,
            });
            changed("sessions");
            // A failure shows in the session itself.
            void sessions.send(id, prompt).catch(() => undefined);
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
            hub.browser.close(id);
            app.desktop.terminals?.close(id);
            sessions.remove(id);
            changed("sessions", "artefacts");
        },
        openSession: (id) => sessions.conversation(id),
        sendMessage: (id, text) => sessions.send(id, text),
        stopSession: (id) => sessions.stop(id),
        answerApproval: (id, answer) => sessions.answer(id, answer),
        search: (query) =>
            store.searchSessions(query).map(({ session, text }) => {
                const at =
                    text?.toLowerCase().indexOf(query.toLowerCase()) ?? -1;
                return {
                    sessionId: session.id,
                    title: session.title,
                    updatedAt: session.updatedAt,
                    snippet:
                        text && at >= 0
                            ? text
                                  .slice(Math.max(0, at - 40), at + 80)
                                  .replace(/\s+/g, " ")
                            : null,
                };
            }),

        readWorkspace: async (id) => {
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
        readDiff: (id, path) => readDiff(hub.cli.look, folderOf(id), path),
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
        openTerminal: (id, columns, rows) => {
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
            const id = store.saveProfile(input);
            changed("profiles");
            return id;
        },
        deleteProfile: (id) => {
            store.deleteProfile(id);
            changed("profiles", "sessions", "triggers");
        },
        listMemories: (profileId) => store.memories(profileId),
        deleteMemory: (id) => {
            store.deleteMemory(id);
            changed("memories");
        },

        listConnectors: async () => hub.list(),
        listCatalog: () => MCP_CATALOG,
        addMcpConnector: (input) => {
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
        addCliConnector: (input) => hub.cli.addCustom(input),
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
        addKubernetesConnector: (input) => hub.cli.addKubernetes(input),
        connectConnector: (id) => {
            if (id === "browser") void hub.browser.install();
            else hub.mcp.reconnect(id);
        },
        cancelConnect: (id) => hub.mcp.cancelSignIn(id),
        removeConnector: (id) => hub.remove(id),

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
            skills.save(skill, previousName);
            changed("skills");
        },
        deleteSkill: async (name) => {
            await app.desktop.trash(skills.path(name));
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
