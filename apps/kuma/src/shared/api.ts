/** The calls the window may make to the main process, and what comes back. */
import type { Conversation, ConversationEvent } from "./conversation";
import type { Provider } from "./models";
import type {
    AppState,
    Artefact,
    ArtefactContent,
    ArtefactGroup,
    Attachment,
    Connector,
    Group,
    KeyName,
    KeyPair,
    KubeContext,
    LocalTool,
    Memory,
    Model,
    NewCliConnector,
    NewKubernetesConnector,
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
    Version,
    Workspace,
} from "./types";
import type { ProviderUsage, RemoteUsage } from "./usage";

export interface KumaApi {
    getState: () => AppState;
    signIn: () => Promise<void>;
    signOut: () => Promise<void>;
    signInTo: (provider: Provider) => Promise<void>;
    cancelSignInTo: (provider: Provider) => void;
    signOutOf: (provider: Provider) => void;
    chatGptWelcomed: () => void;
    setModel: (model: string) => void;
    /** Looks for a new version now, and returns it. */
    checkUpdate: () => Promise<string | null>;
    downloadUpdate: () => Promise<void>;
    /** Restarts Kuma, in its new version. */
    restartToUpdate: () => void;
    /** A key of the user's own, tried first when its owner can say if it works. */
    saveKey: (name: KeyName, key: KeyPair) => Promise<void>;
    removeKey: (name: KeyName) => void;
    /** False: it takes the recovery key of the sessions that are online. */
    turnOnSync: (recoveryKey?: string) => Promise<boolean>;
    turnOffSync: (deleteCopies: boolean) => Promise<void>;
    syncNow: () => Promise<void>;
    /** To the clipboard: the window doesn't get it. */
    copyRecoveryKey: () => void;
    /** Puts Kuma's server on the user's Modal account, or updates it. */
    deployRemote: () => Promise<void>;
    /** Signs the server in to ChatGPT, through this computer's browser. */
    connectRemoteChatGpt: () => Promise<void>;
    cancelRemoteChatGpt: () => void;
    disconnectRemoteChatGpt: () => Promise<void>;
    /** Deletes the server, its sessions and their files. */
    deleteRemote: () => Promise<void>;
    /** `null`: there is no server. */
    getRemoteUsage: () => Promise<RemoteUsage | null>;
    listModels: () => Promise<Model[]>;
    /** With the limits of this model, where each has its own, or of all. */
    getUsage: (
        provider: Provider,
        model: string | null,
    ) => Promise<ProviderUsage>;

    pickFolder: () => Promise<string | null>;
    /** Those too large to be sent come as paths. */
    pickFiles: () => Promise<{ files: Attachment[]; large: string[] }>;
    /** Asks where, then writes it there. */
    saveFile: (
        name: string,
        data: string,
        encoding: "utf8" | "base64",
    ) => Promise<void>;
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
    /** With the number of the last event that is in it. */
    openSession: (id: string) => Promise<Conversation & { seq?: number }>;
    sendMessage: (
        id: string,
        text: string,
        files?: Attachment[],
    ) => Promise<void>;
    /** Returns the messages that were waiting, to put back in the composer. */
    stopSession: (id: string) => Promise<string[]>;
    answerApproval: (id: string, answer: "once" | "session" | "deny") => void;
    /** Answers what the agent asks. */
    answerQuestion: (id: string, text: string) => void;
    search: (query: string) => SearchHit[];

    readWorkspace: (sessionId: string) => Promise<Workspace>;
    readDiff: (sessionId: string, path: string) => Promise<string>;
    /** The instructions of the session's folder. */
    saveInstructions: (sessionId: string, content: string) => void;
    /**
     * Shows the folder, or a file, in the Finder. A file that isn't on this
     * computer is downloaded.
     */
    reveal: (sessionId: string, path?: string) => void | Promise<void>;
    /** A file of the session's folder, in base64. */
    readSessionFile: (sessionId: string, path: string) => Promise<string>;

    /** A session's side chat, made the first time. Returns its id. */
    openSideChat: (sessionId: string) => string;
    /** Deletes what was said on the side, and starts again. */
    clearSideChat: (sessionId: string) => string;
    /** Returns what the terminal has printed so far. */
    openTerminal: (
        sessionId: string,
        columns: number,
        rows: number,
    ) => Promise<string>;
    writeTerminal: (sessionId: string, data: string) => void;
    resizeTerminal: (sessionId: string, columns: number, rows: number) => void;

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
    /** What it was before, the last first. */
    listProfileVersions: (id: string) => Version<ProfileInput>[];
    listMemories: (profileId: string) => Memory[];
    deleteMemory: (id: string) => void;

    listConnectors: () => Promise<Connector[]>;
    /** Signs in in the background: the connector's status says how it goes. */
    addMcpConnector: (input: NewMcpConnector) => string;
    hasGoogleClient: () => boolean;
    /** `owner/name` of what a GitHub account reaches. */
    listRepositories: (connectorId: string) => Promise<string[]>;
    addCliConnector: (input: NewCliConnector) => string;
    /** Returns the one-time code to enter on GitHub's page. */
    startGithubSignIn: () => Promise<string>;
    /** Resolves once the user is through, with the connector's id. */
    finishGithubSignIn: () => Promise<string>;
    cancelGithubSignIn: () => void;
    pickKubeconfig: () => Promise<string | null>;
    listKubeContexts: (kubeconfig: string) => Promise<KubeContext[]>;
    addKubernetesConnector: (input: NewKubernetesConnector) => Promise<string>;
    cancelConnect: (id: string) => void;
    connectConnector: (id: string) => void;
    renameConnector: (id: string, name: string) => void;
    removeConnector: (id: string) => Promise<void>;

    /** The page of a session's browser panel, by its number in Electron. */
    attachBrowser: (sessionId: string, page: number) => void;

    listLocalTools: () => LocalTool[];
    saveLocalTool: (tool: LocalTool) => void;
    deleteLocalTool: (name: string) => void;

    listSkills: () => Skill[];
    saveSkill: (skill: Skill, previousName: string | null) => void;
    listSkillVersions: (name: string) => Version<Skill>[];
    deleteSkill: (name: string) => Promise<void>;
    importSkills: () => Promise<string[]>;

    listArtefacts: () => Artefact[];
    renameArtefact: (id: string, title: string) => void;
    deleteArtefact: (id: string) => void;
    readArtefact: (id: string) => ArtefactContent | null;
    getArtefactState: (id: string) => string | null;
    setArtefactState: (id: string, state: string) => void;
    listArtefactGroups: () => ArtefactGroup[];
    createArtefactGroup: (name: string) => string;
    updateArtefactGroup: (
        id: string,
        change: Partial<Pick<ArtefactGroup, "name" | "collapsed">>,
    ) => void;
    deleteArtefactGroup: (id: string) => void;
    /** `null`: out of its group. */
    moveArtefact: (id: string, groupId: string | null) => void;

    listTriggers: () => Trigger[];
    saveTrigger: (input: TriggerInput) => string;
    deleteTrigger: (id: string) => void;
    runTrigger: (id: string) => Promise<string>;
}

export type ApiMethod = keyof KumaApi;

/** What opens beside a session. */
export type PanelName = "environment" | "side-chat" | "terminal" | "browser";

/** The browser panel's cookies and sign-ins, apart from Kuma's own window. */
export const BROWSER_PARTITION = "persist:browser";

/** What each menu item or shortcut asks the window to do. */
export type Command =
    | "new-session"
    | "search"
    | "settings"
    | "toggle-sidebar"
    | "back"
    | "forward"
    | "next-session"
    | "previous-session"
    | `toggle-${PanelName}`;

export type PushMessage =
    | { type: "changed"; topics: Topic[] }
    | {
          type: "conversation";
          sessionId: string;
          event: ConversationEvent;
          /** Its number: they go up. */
          seq?: number;
      }
    /** From the server, now and then: the connection still works. */
    | { type: "alive" }
    /** Events of the server's sessions may have been missed. */
    | { type: "reconnected" }
    | { type: "command"; command: Command }
    /** `data` is null once the shell has ended. */
    | { type: "terminal"; sessionId: string; data: string | null }
    /** An agent needs the page of its session's browser panel, or it is over. */
    | { type: "browser"; sessionId: string; open: boolean }
    | { type: "open-session"; sessionId: string };

export interface KumaBridge {
    invoke: <TMethod extends ApiMethod>(
        method: TMethod,
        ...args: Parameters<KumaApi[TMethod]>
    ) => Promise<Awaited<ReturnType<KumaApi[TMethod]>>>;
    onPush: (listener: (message: PushMessage) => void) => () => void;
    platform: string;
}
