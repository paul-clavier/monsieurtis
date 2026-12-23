import type {
    CatalogEntry,
    Connector,
    McpConfig,
    NewMcpConnector,
} from "#shared/types";
import type { OAuthClientProvider } from "@modelcontextprotocol/sdk/client/auth.js";
import { UnauthorizedError } from "@modelcontextprotocol/sdk/client/auth.js";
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
import { shell } from "electron";
import { randomBytes } from "node:crypto";
import { listenForRedirect } from "../loopback";
import { expandHome } from "../paths";
import type { Store, StoredConnector } from "../store";
import type { HostedConnector } from "./types";

const OAUTH_PORT = 47616;
const REDIRECT_URL = `http://localhost:${OAUTH_PORT}/mcp/callback`;
const MAX_RESULT = 40_000;

export const MCP_CATALOG: CatalogEntry[] = [
    {
        name: "Linear",
        url: "https://mcp.linear.app/mcp",
        description: "Issues and projects",
        category: "Workspace",
        needsToken: false,
    },
    {
        name: "Notion",
        url: "https://mcp.notion.com/mcp",
        description: "Pages and databases",
        category: "Workspace",
        needsToken: false,
    },
    {
        name: "Atlassian",
        url: "https://mcp.atlassian.com/v1/mcp",
        description: "Jira and Confluence",
        category: "Workspace",
        needsToken: false,
    },
    {
        name: "GitHub",
        url: "https://api.githubcopilot.com/mcp/",
        description: "Repositories, issues and pull requests",
        category: "Coding",
        needsToken: true,
    },
    {
        name: "Sentry",
        url: "https://mcp.sentry.dev/mcp",
        description: "Errors and issues",
        category: "Coding",
        needsToken: false,
    },
];

/** Keeps a server's sign-in in the keychain-encrypted secrets. */
class StoredSignIn implements OAuthClientProvider {
    readonly redirectUrl = REDIRECT_URL;
    readonly clientMetadata = {
        client_name: "Kuma",
        redirect_uris: [REDIRECT_URL],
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
    ) {}

    state = () => this.expectedState;
    clientInformation = () => this.read<OAuthClientInformationMixed>("client");
    saveClientInformation = (info: OAuthClientInformationMixed) =>
        this.write("client", info);
    tokens = () => this.read<OAuthTokens>("tokens");
    saveTokens = (tokens: OAuthTokens) => this.write("tokens", tokens);
    saveCodeVerifier = (verifier: string) => {
        this.verifier = verifier;
    };
    codeVerifier = () => this.verifier;

    redirectToAuthorization = async (url: URL) => {
        if (this.interactive && url.protocol === "https:")
            await shell.openExternal(url.href);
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

interface Connection {
    status: Connector["status"];
    error: string | null;
    client: Client | null;
    tools: Tool[];
}

export const toolPrefix = (name: string): string =>
    name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "")
        .slice(0, 20) || "mcp";

export class McpConnectors {
    private readonly connections = new Map<string, Connection>();

    constructor(
        private readonly store: Store,
        private readonly changed: () => void,
    ) {}

    connectAll() {
        for (const connector of this.stored())
            void this.connect(connector, false);
    }

    async add(input: NewMcpConnector): Promise<string> {
        const id = this.store.addConnector({
            type: "mcp",
            name: input.name,
            config: input.config,
        });
        if (input.token) this.store.setSecret(`${id}:token`, input.token);
        if (input.env && Object.keys(input.env).length > 0)
            this.store.setSecret(`${id}:env`, JSON.stringify(input.env));
        await this.connect(this.find(id), true);
        return id;
    }

    /** Connects again, signing in in the browser if the server asks for it. */
    reconnect(id: string): Promise<void> {
        return this.connect(this.find(id), true);
    }

    async remove(id: string) {
        const client = this.connections.get(id)?.client;
        this.connections.delete(id);
        await client?.close().catch(() => undefined);
    }

    async closeAll() {
        await Promise.all(
            [...this.connections.keys()].map((id) => this.remove(id)),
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
            const client = await this.open(stored, interactive);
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
        } catch (error) {
            connection.status =
                error instanceof UnauthorizedError ? "sign-in" : "error";
            connection.error =
                error instanceof UnauthorizedError
                    ? null
                    : (error as Error).message;
        }
        this.changed();
    }

    private async open(
        stored: StoredConnector,
        interactive: boolean,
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

        const signIn = new StoredSignIn(this.store, stored.id, interactive);
        const transport = () =>
            new StreamableHTTPClientTransport(url, { authProvider: signIn });
        const redirect = interactive
            ? await listenForRedirect(
                  OAUTH_PORT,
                  "/mcp/callback",
                  signIn.expectedState,
              )
            : null;
        try {
            const first = transport();
            const client = newClient();
            try {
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
            redirect?.cancel();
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
        return {
            info: {
                id: stored.id,
                type: "mcp",
                name: stored.name,
                description: address,
                status: connection?.status ?? "connecting",
                detail: connection?.error ?? null,
                removable: true,
                tools: tools.map((tool) => ({
                    name: tool.name,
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
        const result = await client.callTool(
            { name, arguments: args },
            undefined,
            { signal, timeout: 120_000, resetTimeoutOnProgress: true },
        );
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
