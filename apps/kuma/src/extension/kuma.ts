/**
 * Runs inside Pi. It declares the tools the profile grants and sends every
 * call to Kuma's main process, which decides and, for most, does the work.
 * Nothing is enforced here: see `connectors/hub.ts`.
 */
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import {
    createBashToolDefinition,
    createEditToolDefinition,
    createFindToolDefinition,
    createGrepToolDefinition,
    createLsToolDefinition,
    createReadToolDefinition,
    createWriteToolDefinition,
    detectSupportedImageMimeTypeFromFile,
} from "@earendil-works/pi-coding-agent";
import { request } from "node:http";
import { agentFiles, guardedFiles } from "../main/file-tools";
import { sandboxed } from "../main/sandbox";
import { RESUME_COMMAND, RESUME_TEXT } from "../shared/resume";

interface Reply {
    text?: string;
    error?: string;
    /** Where a file tool goes, whatever name it was given. */
    path?: string;
}

const bridge = process.env.KUMA_BRIDGE_URL!;
const token = process.env.KUMA_BRIDGE_TOKEN!;

/** Kuma's own variables: a command the model runs doesn't get them. */
const PRIVATE_ENV = /^(KUMA_|OPENROUTER_|ELECTRON_)/;

/** `fetch` gives up after five minutes; an approval can take longer. */
const call = <T>(
    path: string,
    body: unknown,
    signal?: AbortSignal,
): Promise<T> =>
    new Promise((resolve, reject) => {
        const req = request(
            `${bridge}${path}`,
            {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${token}`,
                    "Content-Type": "application/json",
                },
                signal,
            },
            (res) => {
                let text = "";
                res.setEncoding("utf8");
                res.on("data", (chunk: string) => (text += chunk));
                res.on("end", () => {
                    try {
                        resolve(JSON.parse(text) as T);
                    } catch {
                        reject(new Error("Kuma didn't answer"));
                    }
                });
            },
        );
        req.on("error", reject);
        req.end(JSON.stringify(body));
    });

export default async function kuma(pi: ExtensionAPI) {
    const { tools, shell } = await call<{
        tools: {
            name: string;
            label: string;
            description: string;
            parameters: Record<string, unknown>;
            deferred?: boolean;
        }[];
        shell: string[] | null;
    }>("/session/tools", {});

    for (const { deferred, ...tool } of tools)
        pi.registerTool({
            ...tool,
            ...(deferred ? { exposure: "deferred" as const } : {}),
            parameters: tool.parameters as never,
            async execute(_id, args, signal) {
                const reply = await call<Reply>(
                    "/session/call",
                    { name: tool.name, args },
                    signal,
                );
                if (reply.error !== undefined) throw new Error(reply.error);
                return {
                    content: [{ type: "text", text: reply.text ?? "" }],
                    details: undefined,
                };
            },
        });

    if (shell)
        pi.registerTool(
            createBashToolDefinition(process.cwd(), {
                spawnHook: ({ command, cwd, env }) => ({
                    cwd,
                    env: Object.fromEntries(
                        Object.entries(env).filter(
                            ([name]) => !PRIVATE_ENV.test(name),
                        ),
                    ),
                    command: sandboxed(shell, command),
                }),
            }),
        );

    const files = process.env.KUMA_SANDBOX ? agentFiles() : guardedFiles(shell);
    if (files) {
        const cwd = process.cwd();
        pi.registerTool(
            createReadToolDefinition(cwd, {
                operations: {
                    ...files.read,
                    detectImageMimeType: detectSupportedImageMimeTypeFromFile,
                },
            }),
        );
        pi.registerTool(createLsToolDefinition(cwd, { operations: files.ls }));
        pi.registerTool(
            createEditToolDefinition(cwd, { operations: files.edit }),
        );
        pi.registerTool(
            createWriteToolDefinition(cwd, { operations: files.write }),
        );
        pi.registerTool(files.steady(createGrepToolDefinition(cwd)));
        pi.registerTool(files.steady(createFindToolDefinition(cwd)));
    }

    pi.registerCommand(RESUME_COMMAND, {
        description: "Goes on after a pause",
        handler: async () =>
            pi.sendMessage(
                {
                    customType: RESUME_COMMAND,
                    content: RESUME_TEXT,
                    display: false,
                },
                { triggerTurn: true },
            ),
    });

    const hosted = new Set(tools.map((tool) => tool.name));
    pi.on("tool_call", async (event, ctx) => {
        if (hosted.has(event.toolName)) return;
        const reply = await call<Reply>(
            "/session/authorize",
            { name: event.toolName, args: event.input },
            ctx.signal,
        );
        if (reply.error !== undefined)
            return { block: true, reason: reply.error };
        if (reply.path !== undefined)
            (event.input as { path?: string }).path = reply.path;
    });
}
