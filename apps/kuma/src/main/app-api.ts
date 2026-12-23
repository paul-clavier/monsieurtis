import type { KumaApi } from "#shared/api";
import {
    readLocalTools,
    removeLocalTool,
    writeLocalTool,
} from "#shared/local-tools";
import type { Model, Topic } from "#shared/types";
import { GROQ_MODELS } from "@earendil-works/pi-ai/providers/groq.models";
import type { BrowserWindow } from "electron";
import { dialog, shell } from "electron";
import { homedir } from "node:os";
import type { Auth } from "./auth";
import type { ConnectorHub } from "./connectors/hub";
import { MCP_CATALOG } from "./connectors/mcp";
import { paths } from "./paths";
import type { Sessions } from "./sessions";
import type { Skills } from "./skills";
import type { Store } from "./store";
import type { Triggers } from "./triggers";

export const DEFAULT_MODEL = "openai/gpt-oss-120b";
const MAX_STATE = 5 * 1024 * 1024;

const titleOf = (prompt: string) =>
    (prompt.trim().split("\n")[0] ?? "").slice(0, 80) || "New session";

export const createApi = (app: {
    store: Store;
    auth: Auth;
    noAuth: boolean;
    skills: Skills;
    sessions: Sessions;
    hub: ConnectorHub;
    triggers: Triggers;
    groqUrl: string;
    window: () => BrowserWindow | null;
    changed: (...topics: Topic[]) => void;
}): KumaApi => {
    const { store, auth, skills, sessions, hub, triggers, changed } = app;

    /** Groq's answer is also how a key is checked. */
    const groqModels = async (key: string): Promise<Model[]> => {
        const response = await fetch(`${app.groqUrl}/models`, {
            headers: { Authorization: `Bearer ${key}` },
        });
        if (response.status === 401) throw new Error("Groq refused this key");
        if (!response.ok)
            throw new Error(`Groq didn't answer (${response.status})`);
        const { data } = (await response.json()) as { data: { id: string }[] };
        const offered = new Set(data.map((model) => model.id));
        // Only the ones Pi can drive: the rest are for speech or moderation.
        return Object.values(GROQ_MODELS)
            .filter((m) => offered.has(m.id) && !m.id.includes("safeguard"))
            .map(({ id, name }) => ({ id, name }));
    };

    const pick = async (options: Electron.OpenDialogOptions) => {
        const window = app.window();
        const { filePaths } = window
            ? await dialog.showOpenDialog(window, options)
            : await dialog.showOpenDialog(options);
        return filePaths;
    };

    return {
        getState: () => ({
            user: app.noAuth ? { email: null, name: "Local" } : auth.user(),
            authError: auth.error,
            hasGroqKey: store.secret("groq") !== null,
            model: store.setting("model") ?? DEFAULT_MODEL,
            webhookError: triggers.webhookError,
            home: homedir(),
        }),
        signIn: () => auth.signIn(),
        signOut: () => auth.signOut(),
        setGroqKey: async (key) => {
            await groqModels(key.trim());
            store.setSecret("groq", key.trim());
            changed("state");
        },
        removeGroqKey: () => {
            store.setSecret("groq", null);
            changed("state");
        },
        setModel: (model) => {
            store.setSetting("model", model);
            changed("state");
        },
        listModels: async () => {
            const key = store.secret("groq");
            return key ? groqModels(key) : [];
        },

        pickFolder: async () =>
            (
                await pick({ properties: ["openDirectory", "createDirectory"] })
            )[0] ?? null,
        pickFiles: () => pick({ properties: ["openFile", "multiSelections"] }),
        openExternal: async (url) => {
            if (/^(https?|mailto):/i.test(url)) await shell.openExternal(url);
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
        addCliConnector: ({ name, binary, credentialPaths }) => {
            if (!/^[\w.-]+$/.test(binary))
                throw new Error("Enter the command's name, without a path");
            const id = store.addConnector({
                type: "cli",
                name,
                config: { binary, credentialPaths },
            });
            changed("connectors");
            return id;
        },
        connectConnector: (id) =>
            id === "browser" ? hub.browser.install() : hub.mcp.reconnect(id),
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
            await shell.trashItem(skills.path(name));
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
            store.updateArtefact(id, { title });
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

        listTriggers: () => triggers.list(),
        saveTrigger: (input) => triggers.save(input),
        deleteTrigger: (id) => {
            store.deleteTrigger(id);
            changed("triggers");
        },
        runTrigger: async (id) => triggers.run(id),
    };
};
