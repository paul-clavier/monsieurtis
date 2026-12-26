/**
 * A session's tools, for Claude Code. Those that Pi runs in its own process
 * (files, terminal) are run here, by Pi's code: a profile means the same
 * whichever program runs the session.
 */
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import type { CallToolResult, Tool } from "@modelcontextprotocol/sdk/types.js";
import {
    CallToolRequestSchema,
    ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import type { IncomingMessage, ServerResponse } from "node:http";
import { SERVER } from "./claude-events";
import type { ConnectorHub } from "./connectors/hub";
import type { ToolContext } from "./connectors/types";
import { guardedFiles } from "./file-tools";
import { paths } from "./paths";
import { sandboxed } from "./sandbox";
import type { StoredSession } from "./store";

/** A call may wait long for the user: something has to pass meanwhile. */
const KEEP_ALIVE_MS = 20_000;

/** What is used of Pi's own type, which it doesn't export. */
interface LocalTool {
    name: string;
    description: string;
    parameters: unknown;
    prepareArguments?: (args: unknown) => unknown;
    execute: (
        id: string,
        args: Record<string, unknown>,
        signal: AbortSignal,
    ) => Promise<{ content: unknown }>;
}

const READ_ONLY = new Set(["read", "ls", "grep", "find"]);

/** The environment of a session's commands. */
export const terminalEnv = (
    hub: ConnectorHub,
    session: StoredSession,
): Record<string, string> => {
    const env: Record<string, string> = {
        GIT_CONFIG_GLOBAL: hub.gitConfigFile(session),
        GIT_CONFIG_NOSYSTEM: "1",
    };
    for (const name of ["HOME", "PATH", "USER", "SHELL", "LANG", "TMPDIR"])
        if (process.env[name]) env[name] = process.env[name];
    return env;
};

/** Loaded when it is needed: it is large. */
const loadPi = () => {
    // Where it looks for programs, and that it downloads none.
    process.env.PI_CODING_AGENT_DIR = paths.pi;
    process.env.PI_OFFLINE = "1";
    return import("@earendil-works/pi-coding-agent");
};

/** The project's own instructions (AGENTS.md, CLAUDE.md), as Pi finds them. */
export const projectInstructions = async (folder: string): Promise<string> => {
    const { loadProjectContextFiles } = await loadPi();
    return loadProjectContextFiles({ cwd: folder, agentDir: paths.pi })
        .map(
            ({ path, content }) =>
                `<instructions path="${path}">\n${content}\n</instructions>`,
        )
        .join("\n\n");
};

const localTools = async (
    names: string[],
    folder: string,
    shell: string[] | null,
    env: Record<string, string>,
): Promise<LocalTool[]> => {
    const pi = await loadPi();
    const files = guardedFiles(shell);
    const steady = files?.steady ?? (<T>(tool: T) => tool);
    const make: Record<string, () => unknown> = {
        read: () =>
            pi.createReadTool(folder, {
                operations: files
                    ? {
                          ...files.read,
                          detectImageMimeType:
                              pi.detectSupportedImageMimeTypeFromFile,
                      }
                    : undefined,
            }),
        ls: () => pi.createLsTool(folder, { operations: files?.ls }),
        grep: () => steady(pi.createGrepTool(folder)),
        find: () => steady(pi.createFindTool(folder)),
        write: () => pi.createWriteTool(folder, { operations: files?.write }),
        edit: () => pi.createEditTool(folder, { operations: files?.edit }),
        bash: () =>
            // Never without its sandbox.
            shell &&
            pi.createBashTool(folder, {
                exposeSessionEnvironment: false,
                spawnHook: ({ command, cwd }) => ({
                    cwd,
                    env,
                    command: sandboxed(shell, command),
                }),
            }),
    };
    return names.map((name) => make[name]?.()).filter(Boolean) as LocalTool[];
};

const answer = (text: string, isError = false): CallToolResult => ({
    content: [{ type: "text", text }],
    isError,
});

export const serveTools = async (
    hub: ConnectorHub,
    context: ToolContext,
    piTools: string[],
    request: IncomingMessage,
    response: ServerResponse,
): Promise<void> => {
    // One answer to each request: there is no stream to listen to.
    if (request.method !== "POST")
        return void response.writeHead(405, { Allow: "POST" }).end();

    const { session, folder, signal } = context;
    const { tools: hosted, shell } = hub.agentTools(session);
    const local = await localTools(
        piTools,
        folder,
        shell,
        terminalEnv(hub, session),
    );

    const server = new Server(
        { name: SERVER, version: "1.0.0" },
        { capabilities: { tools: {} } },
    );
    server.setRequestHandler(ListToolsRequestSchema, () => ({
        tools: [
            ...local.map((tool) => ({
                name: tool.name,
                description: tool.description,
                inputSchema: tool.parameters,
                annotations: { readOnlyHint: READ_ONLY.has(tool.name) },
            })),
            ...hosted.map((tool) => ({
                name: tool.name,
                title: tool.label,
                description: tool.description,
                inputSchema: tool.parameters,
            })),
        ] as Tool[],
    }));
    server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
        const { name, arguments: given = {} } = params;
        try {
            const tool = local.find((t) => t.name === name);
            if (!tool) return answer(await hub.call(name, given, context));
            const { validateToolArguments } =
                await import("@earendil-works/pi-ai");
            const args = validateToolArguments(tool as never, {
                type: "toolCall",
                id: name,
                name,
                arguments: (tool.prepareArguments?.(given) ?? given) as never,
            }) as Record<string, unknown>;
            const { error, path } = await hub.authorize(name, args, context);
            if (error) return answer(error, true);
            if (path) args.path = path;
            const { content } = await tool.execute(name, args, signal);
            return { content } as CallToolResult;
        } catch (error) {
            return answer((error as Error).message, true);
        }
    });

    const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
    });
    const keepAlive = setInterval(() => {
        if (response.headersSent && !response.writableEnded)
            response.write(": waiting\n\n");
    }, KEEP_ALIVE_MS);
    response.on("close", () => {
        clearInterval(keepAlive);
        void server.close();
    });
    await server.connect(transport as never);
    await transport.handleRequest(request, response);
};
