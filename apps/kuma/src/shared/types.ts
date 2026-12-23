/** Everything the main process and the window exchange. Plain data only. */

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
}

export interface Group {
    id: string;
    name: string;
    parentId: string | null;
    collapsed: boolean;
    position: number;
}

export interface ConnectorGrant {
    enabled: boolean;
    /** Tools set apart from their default mode. */
    tools: Record<string, ToolMode>;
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
    defaultMode: ToolMode;
}

export interface Connector {
    id: string;
    type: ConnectorType;
    name: string;
    description: string;
    tools: ConnectorTool[];
    status: "ready" | "connecting" | "sign-in" | "missing" | "error";
    /** The account a CLI is signed in to, a server's address, or an error. */
    detail: string | null;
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
}

export interface NewCliConnector {
    name: string;
    binary: string;
    /** Folders and files holding this CLI's login. */
    credentialPaths: string[];
}

export interface CatalogEntry {
    name: string;
    url: string;
    description: string;
    category: "Workspace" | "Coding";
    needsToken: boolean;
}

export interface LocalToolParam {
    name: string;
    description: string;
    required: boolean;
}

/** A tool the user defined, run as `kuma run <name> --param value`. */
export interface LocalTool {
    name: string;
    description: string;
    params: LocalToolParam[];
    script: string;
    /** Off until the user reviewed it, when an agent wrote it. */
    enabled: boolean;
    author: "user" | "agent";
}

export interface Skill {
    /** Folder name, and what `/name` calls. */
    name: string;
    description: string;
    content: string;
}

export interface Artefact {
    id: string;
    title: string;
    sessionId: string | null;
    createdAt: number;
    updatedAt: number;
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
    nextRunAt: number | null;
    lastRunAt: number | null;
    /** Webhooks only. */
    url: string | null;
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
}

export interface NewSession {
    prompt: string;
    folder: string | null;
    profileId: string;
    model: string | null;
}

export interface Approval {
    id: string;
    sessionId: string;
    title: string;
    detail: string;
}

export interface Model {
    id: string;
    name: string;
}

export interface AppState {
    user: { email: string | null; name: string | null } | null;
    authError: string | null;
    hasGroqKey: boolean;
    model: string;
    webhookError: string | null;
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
    | "localTools";
