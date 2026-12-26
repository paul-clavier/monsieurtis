import { grafanaStack, providerOfUrl } from "#shared/connector-providers";
import type {
    Connector,
    McpConfig,
    NewMcpConnector,
    OAuthClient,
    ToolAccess,
} from "#shared/types";
import { MCP_REDIRECT_URL } from "#shared/types";
import type { OAuthClientProvider } from "@modelcontextprotocol/sdk/client/auth.js";
import {
    auth,
    UnauthorizedError,
} from "@modelcontextprotocol/sdk/client/auth.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import {
    getDefaultEnvironment,
    StdioClientTransport,
} from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type {
    OAuthClientInformationMixed,
    OAuthTokens,
} from "@modelcontextprotocol/sdk/shared/auth.js";
import type { Tool } from "@modelcontextprotocol/sdk/types.js";
import { createHash, randomBytes } from "node:crypto";
import { listenForRedirect, SignInCancelled } from "../loopback";
import { expandHome } from "../paths";
import type { Store, StoredConnector } from "../store";
import type { HostedConnector } from "./types";

const REDIRECT = new URL(MCP_REDIRECT_URL);
const MAX_RESULT = 40_000;

const isGoogle = (config: McpConfig) =>
    config.transport === "http" &&
    new URL(config.url).hostname.endsWith(".googleapis.com");

/**
 * What Google's documentation asks for each server. Left alone, a sign-in asks
 * for everything the server could ever use, deleting all mail included.
 */
const GOOGLE_SCOPES: Record<string, string[]> = {
    "gmailmcp.googleapis.com": [
        "gmail.readonly",
        "gmail.compose",
        "gmail.modify",
        "gmail.settings.basic",
    ],
    "drivemcp.googleapis.com": ["drive.readonly", "drive.file"],
    "calendarmcp.googleapis.com": [
        "calendar.calendarlist.readonly",
        "calendar.events.freebusy",
        "calendar.events.readonly",
        "calendar.events",
    ],
};

const googleScope = (host: string): string | null =>
    GOOGLE_SCOPES[host]
        ?.map((scope) => `https://www.googleapis.com/auth/${scope}`)
        // To say whose account it is.
        .concat("openid", "email")
        .join(" ") ?? null;

/** One registration serves all of Google's servers. */
export const GOOGLE_CLIENT = "google:client";

const emailOf = (idToken: string): string | null => {
    try {
        const { email } = JSON.parse(
            Buffer.from(idToken.split(".")[1] ?? "", "base64url").toString(),
        ) as { email?: unknown };
        return typeof email === "string" ? email : null;
    } catch {
        return null;
    }
};

/** Whose account a server's answer is about: an email address, or a name. */
export const accountIn = (answer: string): string | null =>
    /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/.exec(answer)?.[0] ??
    /"(?:display_?name|login|username|name)"\s*:\s*"([^"\\]{1,60})"/i.exec(
        answer,
    )?.[1] ??
    null;

/** Keeps a server's sign-in in the keychain-encrypted secrets. */
class StoredSignIn implements OAuthClientProvider {
    readonly redirectUrl = MCP_REDIRECT_URL;
    readonly clientMetadata = {
        client_name: "Kuma",
        redirect_uris: [MCP_REDIRECT_URL],
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
    };
    readonly expectedState = randomBytes(24).toString("base64url");
    private verifier = "";

    constructor(
        private readonly store: Store,
        private readonly id: string,
        /** Only a sign-in the user asked for opens the browser. */
        private readonly interactive: boolean,
        /** Where the registration the user made themself is, if they did. */
        private readonly ownClient: string,
        /** What to ask for, instead of what the server lists. */
        private readonly scope: string | null,
        private readonly browse: (url: string) => Promise<void>,
        private readonly opened: () => void,
    ) {}

    state = () => this.expectedState;
    clientInformation = (): OAuthClientInformationMixed | undefined => {
        const own = this.store.secret(this.ownClient);
        if (!own) return this.read<OAuthClientInformationMixed>("client");
        const { id, secret } = JSON.parse(own) as OAuthClient;
        return { client_id: id, client_secret: secret };
    };
    saveClientInformation = (info: OAuthClientInformationMixed) =>
        this.write("client", info);
    tokens = () => this.read<OAuthTokens>("tokens");
    saveTokens = (tokens: OAuthTokens) => {
        this.write("tokens", tokens);
        const email = tokens.id_token && emailOf(tokens.id_token);
        if (email) this.store.setSecret(`${this.id}:account`, email);
    };
    saveCodeVerifier = (verifier: string) => {
        this.verifier = verifier;
    };
    codeVerifier = () => this.verifier;

    redirectToAuthorization = async (url: URL) => {
        if (!this.interactive || !/^https?:$/.test(url.protocol)) return;
        if (url.hostname === "accounts.google.com") {
            // Without these, Google signs the user out after an hour.
            url.searchParams.set("access_type", "offline");
            url.searchParams.set("prompt", "consent select_account");
        }
        if (this.scope) url.searchParams.set("scope", this.scope);
        await this.browse(url.href);
        this.opened();
    };

    invalidateCredentials = (
        scope: "all" | "client" | "tokens" | "verifier" | "discovery",
    ) => {
        if (scope === "all" || scope === "client") this.write("client", null);
        if (scope === "all" || scope === "tokens") this.write("tokens", null);
    };

    private read<T>(key: string): T | undefined {
        const value = this.store.secret(`${this.id}:${key}`);
        return value ? (JSON.parse(value) as T) : undefined;
    }

    private write(key: string, value: unknown) {
        this.store.setSecret(
            `${this.id}:${key}`,
            value === null ? null : JSON.stringify(value),
        );
    }
}

/** Servers answer with pages or JSON: keeps what a person can read. */
const explain = (error: Error): string => {
    const message = error.message.replace(/\s+/g, " ").trim();
    if (/fetch failed|ENOTFOUND|ECONNREFUSED/.test(message))
        return "The server can't be reached";
    if (/ENOENT/.test(message)) return "The command isn't installed";
    if (/dynamic client registration/i.test(message))
        return "This server needs a client ID";
    if (/\b401\b|unauthorized/i.test(message))
        return "The server refused this sign-in";
    return message.slice(0, 200);
};

const providerOf = ({ config }: StoredConnector) => {
    const { transport, ...server } = config as McpConfig;
    return transport === "http"
        ? providerOfUrl((server as { url: string }).url)
        : undefined;
};

interface Connection {
    status: Connector["status"];
    error: string | null;
    client: Client | null;
    tools: Tool[];
}

const MAX_PREFIX = 20;

export const toolPrefix = (name: string): string => {
    const words = name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "");
    if (words.length <= MAX_PREFIX) return words || "mcp";
    // Two accounts whose names only differ at the end stay apart.
    const mark = createHash("sha256").update(words).digest("hex").slice(0, 4);
    return `${words.slice(0, MAX_PREFIX - 5)}_${mark}`;
};

export class McpConnectors {
    private readonly connections = new Map<string, Connection>();
    /** The one sign-in under way: they all come back to the same port. */
    private signingIn: { id: string; cancel: () => Promise<void> } | null =
        null;

    constructor(
        private readonly store: Store,
        private readonly changed: () => void,
        private readonly browse: (url: string) => Promise<void>,
    ) {}

    connectAll() {
        for (const connector of this.stored())
            void this.connect(connector, false);
    }

    hasGoogleClient = () => this.store.secret(GOOGLE_CLIENT) !== null;

    add(input: NewMcpConnector): string {
        const google = isGoogle(input.config);
        if (google && !input.client && !input.token && !this.hasGoogleClient())
            throw new Error("Enter Google's client ID");
        const id = this.store.addConnector({
            type: "mcp",
            name: input.name,
            config: input.config,
        });
        if (input.token) this.store.setSecret(`${id}:token`, input.token);
        if (input.env && Object.keys(input.env).length > 0)
            this.store.setSecret(`${id}:env`, JSON.stringify(input.env));
        if (input.client)
            this.store.setSecret(
                google ? GOOGLE_CLIENT : `${id}:own-client`,
                JSON.stringify(input.client),
            );
        void this.connect(this.find(id), true);
        return id;
    }

    /** Connects again, signing in in the browser if the server asks for it. */
    reconnect(id: string) {
        void this.connect(this.find(id), true);
    }

    cancelSignIn(id: string) {
        if (this.signingIn?.id === id) void this.signingIn.cancel();
    }

    async remove(id: string) {
        this.cancelSignIn(id);
        await this.disconnect(id);
    }

    private async disconnect(id: string) {
        const client = this.connections.get(id)?.client;
        this.connections.delete(id);
        await client?.close().catch(() => undefined);
    }

    async closeAll() {
        await Promise.all(
            [...this.connections.keys()].map((id) => this.disconnect(id)),
        );
    }

    list(): HostedConnector[] {
        return this.stored().map((stored) => this.build(stored));
    }

    private stored(): StoredConnector[] {
        return this.store.connectors().filter((c) => c.type === "mcp");
    }

    private find(id: string): StoredConnector {
        const connector = this.stored().find((c) => c.id === id);
        if (!connector) throw new Error("Unknown connector");
        return connector;
    }

    private async connect(stored: StoredConnector, interactive: boolean) {
        const { id } = stored;
        await this.connections
            .get(id)
            ?.client?.close()
            .catch(() => undefined);
        const connection: Connection = {
            status: "connecting",
            error: null,
            client: null,
            tools: this.connections.get(id)?.tools ?? [],
        };
        this.connections.set(id, connection);
        this.changed();
        try {
            const client = await this.open(stored, interactive, () => {
                connection.status = "waiting";
                this.changed();
            });
            const tools: Tool[] = [];
            let cursor: string | undefined;
            do {
                const page = await client.listTools({ cursor });
                tools.push(...page.tools);
                cursor = page.nextCursor;
            } while (cursor);
            client.onclose = () => {
                if (this.connections.get(id) !== connection) return;
                connection.client = null;
                connection.status = "error";
                connection.error = "Disconnected";
                this.changed();
            };
            Object.assign(connection, { client, tools, status: "ready" });
            // A new sign-in may be another account's.
            if (interactive || !this.store.secret(`${id}:account`))
                void this.readAccount(stored, client, tools).catch(
                    () => undefined,
                );
        } catch (error) {
            connection.status =
                error instanceof UnauthorizedError ||
                error instanceof SignInCancelled
                    ? "sign-in"
                    : "error";
            connection.error =
                connection.status === "sign-in"
                    ? null
                    : explain(error as Error);
        }
        this.changed();
    }

    /** Asks the server whose account it is, if it has a tool for that. */
    private async readAccount(
        stored: StoredConnector,
        client: Client,
        tools: Tool[],
    ) {
        const { tool, args } = providerOf(stored)?.whoAmI ?? {
            tool: "whoami",
            args: {},
        };
        if (!tools.some((t) => t.name === tool)) return;
        const { content, isError } = await client.callTool(
            { name: tool, arguments: args },
            undefined,
            { timeout: 20_000 },
        );
        const text = (content as { text?: string }[])
            .map((part) => part.text ?? "")
            .join("\n");
        const account = isError ? null : accountIn(text);
        // It may have been removed meanwhile.
        if (!account || this.connections.get(stored.id)?.client !== client)
            return;
        this.store.setSecret(`${stored.id}:account`, account);
        this.changed();
    }

    private async open(
        stored: StoredConnector,
        interactive: boolean,
        waiting: () => void,
    ): Promise<Client> {
        const newClient = () => new Client({ name: "Kuma", version: "0.1.0" });
        const config = stored.config as McpConfig;

        if (config.transport === "stdio") {
            const env = this.store.secret(`${stored.id}:env`);
            const client = newClient();
            await client.connect(
                new StdioClientTransport({
                    command: expandHome(config.command),
                    args: config.args,
                    stderr: "ignore",
                    env: {
                        ...getDefaultEnvironment(),
                        PATH: process.env.PATH ?? "",
                        ...(env
                            ? (JSON.parse(env) as Record<string, string>)
                            : {}),
                    },
                }),
            );
            return client;
        }

        const url = new URL(config.url);
        const token = this.store.secret(`${stored.id}:token`);
        if (token) {
            const client = newClient();
            await client.connect(
                new StreamableHTTPClientTransport(url, {
                    requestInit: {
                        headers: { Authorization: `Bearer ${token}` },
                    },
                }),
            );
            return client;
        }

        const google = isGoogle(config);
        const signIn = new StoredSignIn(
            this.store,
            stored.id,
            interactive,
            google ? GOOGLE_CLIENT : `${stored.id}:own-client`,
            googleScope(url.hostname),
            this.browse,
            waiting,
        );
        const transport = () =>
            new StreamableHTTPClientTransport(url, { authProvider: signIn });
        // The last sign-in asked for wins, wherever the one before got to.
        if (interactive) await this.signingIn?.cancel();
        const redirect = interactive
            ? await listenForRedirect(
                  Number(REDIRECT.port),
                  REDIRECT.pathname,
                  signIn.expectedState,
              )
            : null;
        const mine = redirect && { id: stored.id, cancel: redirect.cancel };
        if (mine) this.signingIn = mine;
        try {
            const first = transport();
            const client = newClient();
            try {
                // Google lists its tools to anyone, and only refuses their calls:
                // connecting would never ask for the sign-in.
                if (
                    google &&
                    !signIn.tokens() &&
                    (await auth(signIn, { serverUrl: url })) !== "AUTHORIZED"
                )
                    throw new UnauthorizedError();
                await client.connect(first);
                return client;
            } catch (error) {
                if (!redirect || !(error instanceof UnauthorizedError))
                    throw error;
            }
            const code = (await redirect.result).get("code");
            if (!code) throw new Error("The server sent no code");
            await first.finishAuth(code);
            const signedIn = newClient();
            await signedIn.connect(transport());
            return signedIn;
        } finally {
            if (this.signingIn === mine) this.signingIn = null;
            await redirect?.cancel();
        }
    }

    private build(stored: StoredConnector): HostedConnector {
        const connection = this.connections.get(stored.id);
        const config = stored.config as McpConfig;
        const address =
            config.transport === "http"
                ? new URL(config.url).host
                : [config.command, ...config.args].join(" ");
        const tools = connection?.tools ?? [];
        const prefix = toolPrefix(stored.name);
        const provider = providerOf(stored);
        return {
            info: {
                id: stored.id,
                type: "mcp",
                name: stored.name,
                description: address,
                status: connection?.status ?? "connecting",
                detail: connection?.error ?? null,
                removable: true,
                provider: provider?.id ?? null,
                account:
                    (config.transport === "http" && grafanaStack(config.url)) ||
                    this.store.secret(`${stored.id}:account`),
                tools: tools.map((tool) => ({
                    name: tool.name,
                    access: accessOf(tool, provider?.name ?? stored.name),
                    label: tool.annotations?.title ?? tool.title ?? tool.name,
                    description: tool.description ?? "",
                    defaultMode: tool.annotations?.readOnlyHint ? "on" : "ask",
                })),
            },
            tools: tools.map((tool) => ({
                name: `mcp__${prefix}__${tool.name.replace(/[^a-zA-Z0-9_-]/g, "_")}`.slice(
                    0,
                    64,
                ),
                label: `${stored.name}: ${tool.title ?? tool.name}`,
                description: tool.description ?? tool.name,
                parameters: tool.inputSchema,
                grants: [tool.name],
                grantFor: () => tool.name,
                describe: (args) => JSON.stringify(args, null, 2),
                run: (args, { signal }) =>
                    this.call(stored.id, tool.name, args, signal),
            })),
        };
    }

    private signedOut(id: string) {
        const connection = this.connections.get(id);
        if (!connection) return;
        Object.assign(connection, { status: "sign-in", client: null });
        this.changed();
    }

    private async call(
        id: string,
        name: string,
        args: Record<string, unknown>,
        signal: AbortSignal,
    ): Promise<string> {
        if (!this.connections.get(id)?.client)
            await this.connect(this.find(id), false);
        const client = this.connections.get(id)?.client;
        if (!client) throw new Error("This connector isn't connected.");
        const result = await client
            .callTool({ name, arguments: args }, undefined, {
                signal,
                timeout: 120_000,
                resetTimeoutOnProgress: true,
            })
            .catch((error: unknown) => {
                if (!(error instanceof UnauthorizedError)) throw error;
                this.signedOut(id);
                throw new Error(
                    "This connector is signed out. The user signs in again in Connectors.",
                    { cause: error },
                );
            });
        const content = (result.content ?? []) as {
            type: string;
            text?: string;
        }[];
        const text =
            content.map((part) => part.text ?? `[${part.type}]`).join("\n") ||
            JSON.stringify(result.structuredContent ?? {});
        const cut =
            text.length > MAX_RESULT
                ? `${text.slice(0, MAX_RESULT)}\n[result cut]`
                : text;
        if (result.isError) throw new Error(cut);
        return cut;
    }
}

/** Names of tools that look, for the servers that don't say which do. */
const LOOKING =
    /^(get|list|search|read|fetch|find|query|describe|view|lookup)([-_ A-Z]|$)/;

/** The package of a tool: what its server says, or else what its name does. */
export const accessOf = (
    tool: Pick<Tool, "name" | "annotations">,
    server: string,
): ToolAccess => {
    const said = tool.annotations?.readOnlyHint;
    if (said !== undefined) return said ? "read" : "write";
    // "notion-search" is a search.
    const prefix = new RegExp(`^${toolPrefix(server)}[-_]`, "i");
    return LOOKING.test(tool.name.replace(prefix, "")) ? "read" : "write";
};
