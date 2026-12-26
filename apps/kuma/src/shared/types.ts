/** Everything the main process and the window exchange. Plain data only. */
import type { Provider } from "./models";

export type SessionKind = "session" | "routine" | "webhook";

/** What a tool may do in a session: not offered, asks first, or runs. */
export type ToolMode = "off" | "ask" | "on";

export type RunStatus = "idle" | "running" | "waiting" | "error";

export interface Session {
    id: string;
    kind: SessionKind;
    title: string;
    /** `null`: the session works in an empty folder of its own. */
    folder: string | null;
    profileId: string;
    groupId: string | null;
    favorite: boolean;
    unread: boolean;
    triggerId: string | null;
    model: string | null;
    createdAt: number;
    updatedAt: number;
    status: RunStatus;
    /** On the server, not on this computer. */
    remote?: boolean;
}

export interface Group {
    id: string;
    name: string;
    parentId: string | null;
    collapsed: boolean;
    position: number;
}

/** Tools come in two packages: what looks, and what changes something. */
export type ToolAccess = "read" | "write";

/** `write` reads too. */
export type RepositoryAccess = "read" | "write";

export interface ChangedFile {
    /** From the root of the repository. */
    path: string;
    added: number;
    removed: number;
}

/** The folder of a session on this computer. */
export interface Workspace {
    /** `null`: the folder isn't in a git repository. */
    branch: string | null;
    /** Changed since the main branch, committed or not. */
    files: ChangedFile[] | null;
    /** The folder's own AGENTS.md or CLAUDE.md. */
    instructions: { name: string; content: string } | null;
}

export interface ConnectorGrant {
    enabled: boolean;
    /** The mode of a whole package, tools it gets later included. */
    packages?: Partial<Record<ToolAccess, ToolMode>>;
    /** Tools set apart from their package. */
    tools: Record<string, ToolMode>;
    /** GitHub: the only repositories it reaches, in lowercase. Missing: all. */
    repositories?: Record<string, RepositoryAccess>;
}

export interface Profile {
    id: string;
    name: string;
    prompt: string;
    memory: boolean;
    /** Connectors and skills not listed below are included, future ones too. */
    includeAll: boolean;
    connectors: Record<string, ConnectorGrant>;
    skills: Record<string, boolean>;
    isDefault: boolean;
}

export type ProfileInput = Omit<Profile, "id" | "isDefault"> & { id?: string };

export interface Memory {
    id: string;
    profileId: string;
    content: string;
    createdAt: number;
}

export type ConnectorType = "builtin" | "mcp" | "cli" | "local";

export interface ConnectorTool {
    name: string;
    label: string;
    description: string;
    access: ToolAccess;
    defaultMode: ToolMode;
}

/** What an access of type `cli` is to. */
export type AccessKind = "github" | "kubernetes" | "custom";

export interface Connector {
    id: string;
    type: ConnectorType;
    kind?: AccessKind;
    name: string;
    description: string;
    tools: ConnectorTool[];
    /** `waiting`: for the user to sign in, in their browser. */
    status: "ready" | "connecting" | "waiting" | "sign-in" | "error";
    /** The account or the cluster, a server's address, or an error. */
    detail: string | null;
    /** In `CONNECTOR_PROVIDERS`. Null: the user's own server or CLI. */
    provider?: string | null;
    /** Whose it is there. Null: not known. */
    account?: string | null;
    removable: boolean;
}

export type McpConfig =
    | { transport: "http"; url: string }
    | { transport: "stdio"; command: string; args: string[] };

export interface NewMcpConnector {
    name: string;
    config: McpConfig;
    /** Sent as `Authorization: Bearer …`. Without it, the server's sign-in is used. */
    token?: string;
    /** Environment of a stdio server. */
    env?: Record<string, string>;
    /** Kuma's registration with a server that doesn't take new ones itself. */
    client?: OAuthClient;
}

export interface OAuthClient {
    id: string;
    secret?: string;
}

export interface NewCliConnector {
    name: string;
    binary: string;
    /** Its keys, given to it as environment variables. */
    env: Record<string, string>;
}

export interface KubeContext {
    name: string;
    server: string;
    /** Its login is made by a program or a file of another computer. */
    needsToken: boolean;
}

export interface NewKubernetesConnector {
    name: string;
    kubeconfig: string;
    context: string;
    token?: string;
}

/** Where apps come back to after a sign-in. */
export const MCP_REDIRECT_URL = "http://localhost:47616/mcp/callback";

export interface LocalToolParam {
    name: string;
    description: string;
    required: boolean;
}

/** A script the user kept, run as `kuma run <name> --param value`. */
export interface LocalTool {
    name: string;
    description: string;
    params: LocalToolParam[];
    script: string;
    /** Off until the user reviewed it, when an agent wrote it. */
    enabled: boolean;
    author: "user" | "agent";
    /** The session it was kept from. */
    sessionId?: string;
}

/** What a profile or a skill was, before it was changed. */
export interface Version<T> {
    id: string;
    createdAt: number;
    content: T;
}

export interface Skill {
    /** Folder name, and what `/name` calls. */
    name: string;
    description: string;
    /** To find it among the others. */
    tags?: string[];
    content: string;
}

export type ArtefactKind =
    | "html"
    | "markdown"
    | "csv"
    | "text"
    | "image"
    | "pdf";

export interface ArtefactContent {
    kind: ArtefactKind;
    /** A `data:` URL for an image or a PDF. */
    content: string;
}

export interface Artefact {
    id: string;
    title: string;
    /** Missing: from a server of before there were others than `html`. */
    kind?: ArtefactKind;
    sessionId: string | null;
    createdAt: number;
    updatedAt: number;
    /** On the server, not on this computer. */
    remote?: boolean;
}

/** Kept on this computer, for the server's artefacts too. */
export interface ArtefactGroup {
    id: string;
    name: string;
    collapsed: boolean;
    artefactIds: string[];
}

export interface Trigger {
    id: string;
    kind: "routine" | "webhook";
    name: string;
    prompt: string;
    folder: string | null;
    profileId: string;
    enabled: boolean;
    /** Routines only. */
    cron: string | null;
    /** The one its schedule is in. `null`: this computer's. */
    timeZone: string | null;
    nextRunAt: number | null;
    lastRunAt: number | null;
    /** Webhooks only: its public address. */
    url: string | null;
    /** On the server, not on this computer. */
    remote?: boolean;
}

export interface TriggerInput {
    id?: string;
    kind: "routine" | "webhook";
    name: string;
    prompt: string;
    folder: string | null;
    profileId: string;
    enabled: boolean;
    cron: string | null;
    timeZone?: string | null;
    /** On the server, not on this computer. Webhooks always are. */
    remote?: boolean;
}

/** A file given with a message. */
export interface Attachment {
    name: string;
    /** In base64. */
    data: string;
}

export interface NewSession {
    prompt: string;
    files?: Attachment[];
    folder: string | null;
    profileId: string;
    model: string | null;
    /** On the server, not on this computer. */
    remote?: boolean;
}

export interface QuestionOption {
    label: string;
    description?: string;
}

/** Something that waits for the user: to allow a call, or to answer. */
export interface Approval {
    id: string;
    sessionId: string;
    title: string;
    detail: string;
    /** `detail` ends with what changes in a file. */
    diff?: boolean;
    /** The agent asks something, with these answers to choose from. */
    question?: { options: QuestionOption[]; multiple: boolean };
}

export interface Model {
    id: string;
    name: string;
}

/** An account that models run on: signed in to in the browser, or a key. */
export interface Account {
    status: "none" | "waiting" | "ready";
    error: string | null;
}

/** What a user can enter in Settings. It is kept encrypted, and never read back. */
export type KeyName = "openrouter" | "gemini" | "groq" | "modal" | "google";

export interface KeyPair {
    /** Empty when there is only a secret. */
    id: string;
    secret: string;
}

/** The app's version, and the one that can take its place. */
export interface ReleaseState {
    version: string;
    next: string | null;
    /** `ready`: downloaded, and in place once Kuma restarts. */
    status: "idle" | "available" | "downloading" | "ready";
    error: string | null;
}

export interface AppState {
    /** Not on a server. */
    release: ReleaseState | null;
    /** The keys that are set. */
    keys: Record<KeyName, boolean>;
    /** Null: not signed in. Only triggers need it. */
    user: { email: string | null; name: string | null } | null;
    authError: string | null;
    accounts: Record<Provider, Account>;
    /** The ChatGPT plan is used for the first time. */
    welcomeChatGpt: boolean;
    model: string;
    remote: RemoteState;
    /** `null`: there is nobody to upload for. */
    sync?: SyncState | null;
    /** What the app and its server can say to each other. */
    version: number;
    /** On the server: why the clock doesn't know its routines. */
    clockError?: string | null;
    /** On the server: what links it to its user's MonsieurTis account. */
    linkToken?: string | null;
    home: string;
}

export interface SearchHit {
    sessionId: string;
    title: string;
    snippet: string | null;
    updatedAt: number;
}

export type Topic =
    | "state"
    | "sessions"
    | "groups"
    | "profiles"
    | "connectors"
    | "skills"
    | "artefacts"
    | "triggers"
    | "memories"
    | "localTools"
    | "usage";

/** The copies of the sessions online. */
export interface SyncState {
    status: "off" | "on" | "busy" | "error";
    error: string | null;
    /** The user copied the recovery key. */
    keyKept: boolean;
}

/** Kuma's server, for the sessions that go on without this computer. */
export interface RemoteState {
    status: "none" | "deploying" | "connecting" | "ready" | "error";
    error: string | null;
    /** An earlier version of Kuma put it there. */
    outdated?: boolean;
    /** Why its routines aren't run, when they aren't. */
    clockError?: string | null;
    /** Whose models it can run now. */
    providers: Provider[];
    /** What it runs when no model was chosen. */
    model: string;
    /** Its own sign-in to the user's ChatGPT plan. */
    chatgpt: Account;
}
