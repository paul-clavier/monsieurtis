/** The calls the window may make to the main process, and what comes back. */
import type { Conversation, ConversationEvent } from "./conversation";
import type {
    AppState,
    Artefact,
    CatalogEntry,
    Connector,
    Group,
    LocalTool,
    Memory,
    Model,
    NewCliConnector,
    NewMcpConnector,
    NewSession,
    Profile,
    ProfileInput,
    SearchHit,
    Session,
    Skill,
    Topic,
    Trigger,
    TriggerInput,
} from "./types";

export interface KumaApi {
    getState: () => AppState;
    signIn: () => Promise<void>;
    signOut: () => Promise<void>;
    setGroqKey: (key: string) => Promise<void>;
    removeGroqKey: () => void;
    setModel: (model: string) => void;
    listModels: () => Promise<Model[]>;

    pickFolder: () => Promise<string | null>;
    pickFiles: () => Promise<string[]>;
    openExternal: (url: string) => Promise<void>;

    listSessions: () => Session[];
    createSession: (input: NewSession) => Promise<string>;
    updateSession: (
        id: string,
        change: Partial<
            Pick<
                Session,
                | "title"
                | "favorite"
                | "groupId"
                | "profileId"
                | "model"
                | "unread"
            >
        >,
    ) => void;
    deleteSession: (id: string) => Promise<void>;
    openSession: (id: string) => Conversation;
    sendMessage: (id: string, text: string) => Promise<void>;
    /** Returns the messages that were waiting, to put back in the composer. */
    stopSession: (id: string) => Promise<string[]>;
    answerApproval: (id: string, answer: "once" | "session" | "deny") => void;
    search: (query: string) => SearchHit[];

    listGroups: () => Group[];
    createGroup: (name: string, parentId: string | null) => string;
    updateGroup: (
        id: string,
        change: Partial<Pick<Group, "name" | "parentId" | "collapsed">>,
    ) => void;
    deleteGroup: (id: string) => void;

    listProfiles: () => Profile[];
    saveProfile: (input: ProfileInput) => string;
    deleteProfile: (id: string) => void;
    listMemories: (profileId: string) => Memory[];
    deleteMemory: (id: string) => void;

    listConnectors: () => Promise<Connector[]>;
    listCatalog: () => CatalogEntry[];
    addMcpConnector: (input: NewMcpConnector) => Promise<string>;
    addCliConnector: (input: NewCliConnector) => string;
    connectConnector: (id: string) => Promise<void>;
    removeConnector: (id: string) => Promise<void>;

    listLocalTools: () => LocalTool[];
    saveLocalTool: (tool: LocalTool) => void;
    deleteLocalTool: (name: string) => void;

    listSkills: () => Skill[];
    saveSkill: (skill: Skill, previousName: string | null) => void;
    deleteSkill: (name: string) => Promise<void>;
    importSkills: () => Promise<string[]>;

    listArtefacts: () => Artefact[];
    renameArtefact: (id: string, title: string) => void;
    deleteArtefact: (id: string) => void;
    getArtefactState: (id: string) => string | null;
    setArtefactState: (id: string, state: string) => void;

    listTriggers: () => Trigger[];
    saveTrigger: (input: TriggerInput) => string;
    deleteTrigger: (id: string) => void;
    runTrigger: (id: string) => Promise<string>;
}

export type ApiMethod = keyof KumaApi;

/** What each menu item or shortcut asks the window to do. */
export type Command =
    | "new-session"
    | "search"
    | "settings"
    | "toggle-sidebar"
    | "back"
    | "forward"
    | "next-session"
    | "previous-session";

export type PushMessage =
    | { type: "changed"; topics: Topic[] }
    | { type: "conversation"; sessionId: string; event: ConversationEvent }
    | { type: "command"; command: Command }
    | { type: "open-session"; sessionId: string };

export interface KumaBridge {
    invoke: <TMethod extends ApiMethod>(
        method: TMethod,
        ...args: Parameters<KumaApi[TMethod]>
    ) => Promise<Awaited<ReturnType<KumaApi[TMethod]>>>;
    onPush: (listener: (message: PushMessage) => void) => () => void;
    platform: string;
}
