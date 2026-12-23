/**
 * Every tool of a session goes through here: which ones it is offered, and
 * whether each call runs, asks the user first, or is refused.
 */
import {
    readLocalTools,
    toArguments,
    TOOL_NAME,
    toVariables,
    writeLocalTool,
} from "#shared/local-tools";
import type { Connector, Profile, ToolMode } from "#shared/types";
import { writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, isAbsolute, join, resolve } from "node:path";
import {
    decideFile,
    hasSkill,
    isInside,
    modeOf,
    realPath,
    terminalMayRun,
} from "../grants";
import { expandHome, paths } from "../paths";
import { sandboxProfile } from "../sandbox";
import type { Skills } from "../skills";
import type { Store, StoredSession } from "../store";
import { BrowserConnector } from "./browser";
import type { CliConnector } from "./cli";
import { CliConnectors } from "./cli";
import { McpConnectors } from "./mcp";
import { runCommand } from "./run-command";
import type {
    AgentTool,
    HostedConnector,
    HostedTool,
    ToolContext,
} from "./types";
import { objectSchema, text } from "./types";

export type Ask = (question: {
    session: StoredSession;
    title: string;
    detail: string;
    /** What "Allow for this session" remembers. */
    key: string;
    signal: AbortSignal;
}) => Promise<boolean>;

const DENIED = "The user declined this. Don't try it another way.";

/** Above this, tools of MCP servers are searched: Groq takes 128 at most. */
const MAX_DECLARED_MCP_TOOLS = 20;

const FILE_TOOLS: Record<string, "read" | "change"> = {
    read: "read",
    ls: "read",
    grep: "read",
    find: "read",
    write: "change",
    edit: "change",
};

const FILES: Connector = {
    id: "files",
    type: "builtin",
    name: "Files",
    description: "The session's folder. Asks before going outside it",
    status: "ready",
    detail: null,
    removable: false,
    tools: [
        {
            name: "read",
            label: "Read files",
            description: "Read, list and search",
            defaultMode: "on",
        },
        {
            name: "change",
            label: "Change files",
            description: "Create and edit",
            defaultMode: "ask",
        },
    ],
};

const TERMINAL: Connector = {
    id: "terminal",
    type: "builtin",
    name: "Terminal",
    description: "Shell commands, without the CLIs this profile turns off",
    status: process.platform === "darwin" ? "ready" : "error",
    detail: process.platform === "darwin" ? null : "Only on macOS for now",
    removable: false,
    tools: [
        {
            name: "run",
            label: "Run commands",
            description: "Any shell command",
            defaultMode: "ask",
        },
    ],
};

export class ConnectorHub {
    readonly mcp: McpConnectors;
    readonly cli: CliConnectors;
    readonly browser: BrowserConnector;

    constructor(
        private readonly store: Store,
        private readonly skills: Skills,
        private readonly ask: Ask,
        private readonly changed: (
            topic: "connectors" | "artefacts" | "memories" | "localTools",
        ) => void,
    ) {
        this.browser = new BrowserConnector(() => changed("connectors"));
        this.mcp = new McpConnectors(store, () => changed("connectors"));
        this.cli = new CliConnectors(() => changed("connectors"));
    }

    list(): Connector[] {
        return [
            FILES,
            ...(process.platform === "darwin" ? [TERMINAL] : []),
            ...this.hosted().map((c) => c.info),
        ];
    }

    async remove(id: string) {
        await this.mcp.remove(id);
        this.store.deleteConnector(id);
        this.changed("connectors");
    }

    // ---- what a session is offered -----------------------------------------

    /** Names of Pi's own tools this profile grants. */
    piTools(profile: Profile): string[] {
        const files = Object.entries(FILE_TOOLS)
            .filter(([, grant]) => modeOf(profile, FILES, grant) !== "off")
            .map(([name]) => name);
        return this.terminalMode(profile) === "off"
            ? files
            : [...files, "bash"];
    }

    /** The connectors' tools that this profile grants. */
    private granted(
        profile: Profile,
    ): { connector: Connector; tool: HostedTool }[] {
        const used = new Set([
            ...this.piTools(profile),
            ...this.ownTools(profile).map((t) => t.name),
        ]);
        return this.hosted()
            .flatMap(({ info, tools }) =>
                tools.map((tool) => ({ connector: info, tool })),
            )
            .filter(({ connector, tool }) => {
                const granted = tool.grants.some(
                    (g) => modeOf(profile, connector, g) !== "off",
                );
                // Two servers may give tools the same name: the first stays.
                if (!granted || used.has(tool.name)) return false;
                used.add(tool.name);
                return true;
            });
    }

    agentTools(session: StoredSession): {
        tools: AgentTool[];
        sandboxFile: string | null;
    } {
        const profile = this.store.profile(session.profileId);
        const granted = this.granted(profile);
        const fromServers = granted.filter((t) => t.connector.type === "mcp");
        const defer = fromServers.length > MAX_DECLARED_MCP_TOOLS;
        const describe = (tool: HostedTool, deferred: boolean): AgentTool => ({
            name: tool.name,
            label: tool.label,
            description: tool.description,
            parameters: tool.parameters,
            deferred,
        });
        return {
            tools: [
                ...granted.map(({ connector, tool }) =>
                    describe(tool, defer && connector.type === "mcp"),
                ),
                ...this.ownTools(profile).map((t) => describe(t, false)),
            ],
            sandboxFile:
                this.terminalMode(profile) === "off"
                    ? null
                    : this.writeSandbox(session, profile),
        };
    }

    // ---- calls -------------------------------------------------------------

    async call(
        name: string,
        args: Record<string, unknown>,
        context: ToolContext,
    ): Promise<string> {
        const { session, signal } = context;
        const profile = this.store.profile(session.profileId);
        const own = this.ownTools(profile).find((t) => t.name === name);
        if (own) return own.run(args, context);

        const found = this.granted(profile).find((t) => t.tool.name === name);
        if (!found) throw new Error("This tool isn't available any more.");
        const { connector, tool } = found;
        const grant = tool.grantFor(args);
        const mode = modeOf(profile, connector, grant);
        if (mode === "off") throw new Error("Not allowed in this profile.");
        if (
            mode === "ask" &&
            !(await this.ask({
                session,
                title: tool.label,
                detail: tool.describe(args, session),
                key: `${connector.id}:${grant}`,
                signal,
            }))
        )
            throw new Error(DENIED);
        return tool.run(args, context);
    }

    /** Decides for a tool Pi runs itself. Returns why not, or null. */
    async authorize(
        name: string,
        args: Record<string, unknown>,
        { session, folder, signal }: ToolContext,
    ): Promise<string | null> {
        const profile = this.store.profile(session.profileId);

        if (name === "bash") {
            const mode = this.terminalMode(profile);
            if (mode === "off") return "Not allowed in this profile.";
            // The profile may have changed since the session started.
            this.writeSandbox(session, profile);
            if (mode === "on") return null;
            const allowed = await this.ask({
                session,
                title: "Run a command",
                detail: String(args.command),
                key: "terminal:run",
                signal,
            });
            return allowed ? null : DENIED;
        }

        // It only looks among the tools the profile grants.
        if (name === "tool_search") return null;
        const grant = FILE_TOOLS[name];
        if (!grant) return "Unknown tool.";
        const given = expandHome(String(args.path ?? ".").replace(/^@/, ""));
        const realFolder = realPath(folder);
        const path = realPath(
            isAbsolute(given) ? given : resolve(realFolder, given),
        );
        const outcome = decideFile({
            mode: modeOf(profile, FILES, grant),
            path,
            folder: realFolder,
            ownFolder: session.folder === null,
            protectedPaths: this.protectedPaths(profile).map(realPath),
            recursive: name === "grep" || name === "find",
        });
        if (outcome.decision === "deny") return outcome.reason;
        if (outcome.decision === "allow") return null;
        const inside = isInside(realFolder, path);
        const allowed = await this.ask({
            session,
            title: `${grant === "read" ? "Read" : "Change"} ${basename(path)}`,
            detail: [
                path,
                args.content ??
                    (args.edits ? JSON.stringify(args.edits, null, 2) : null),
            ]
                .filter(Boolean)
                .join("\n\n"),
            key: inside ? `files:${grant}` : `files:${grant}:${path}`,
            signal,
        });
        return allowed ? null : DENIED;
    }

    // ---- terminal ----------------------------------------------------------

    private terminalMode(profile: Profile): ToolMode {
        return process.platform === "darwin"
            ? modeOf(profile, TERMINAL, "run")
            : "off";
    }

    /** The CLIs this profile keeps out of the terminal. */
    private blockedClis(profile: Profile): CliConnector[] {
        const terminal = this.terminalMode(profile);
        return this.cli.list(this.store.connectors()).filter(
            ({ info }) =>
                !terminalMayRun(
                    terminal,
                    info.tools.map((t) => modeOf(profile, info, t.name)),
                ),
        );
    }

    private protectedPaths(profile: Profile): string[] {
        return [
            paths.root,
            join(homedir(), "Library", "Application Support", "Kuma"),
            join(homedir(), "Library", "Keychains"),
            ...this.blockedClis(profile).flatMap((c) => c.credentialPaths),
        ];
    }

    private writeSandbox(session: StoredSession, profile: Profile): string {
        const file = join(paths.runtime, `${session.id}.sb`);
        writeFileSync(
            file,
            sandboxProfile({
                blockedBinaries: this.blockedClis(profile).map((c) => c.binary),
                protectedPaths: this.protectedPaths(profile).map(realPath),
                readablePaths: [realPath(paths.skills)],
                allowedPaths: session.folder
                    ? []
                    : [realPath(join(paths.workspaces, session.id))],
            }),
        );
        return file;
    }

    // ---- connectors Kuma runs ----------------------------------------------

    private hosted(): HostedConnector[] {
        return [
            this.browser.build(),
            this.artefacts(),
            this.localTools(),
            ...this.cli.list(this.store.connectors()),
            ...this.mcp.list(),
        ];
    }

    private artefacts(): HostedConnector {
        const grant = {
            grants: ["write"],
            grantFor: () => "write",
            describe: (args: Record<string, unknown>) => String(args.title),
        };
        const find = (id: unknown) => {
            const artefact = this.store.artefact(String(id));
            if (!artefact) throw new Error("No such artefact");
            return artefact;
        };
        return {
            info: {
                id: "artefacts",
                type: "builtin",
                name: "Artefacts",
                description: "Pages and small apps, kept on this computer",
                status: "ready",
                detail: null,
                removable: false,
                tools: [
                    {
                        name: "write",
                        label: "Create and edit",
                        description: "Artefacts of any session",
                        defaultMode: "on",
                    },
                ],
            },
            tools: [
                {
                    ...grant,
                    name: "artefact_save",
                    label: "Save artefact",
                    description:
                        "Create an artefact, or replace one when `id` is given: a self-contained HTML page the user can open and use, for a document, a tracker, a chart or a small app. Put all CSS and JavaScript inline: it has no network access. To remember data between openings, call `await kuma.getState()` (null at first) and `await kuma.setState(value)` with any JSON value; localStorage doesn't work.",
                    parameters: objectSchema(
                        {
                            id: text("The artefact to replace"),
                            title: text("A short title"),
                            html: text("The whole HTML document"),
                        },
                        ["title", "html"],
                    ),
                    run: async (args, { session }) => {
                        const title = String(args.title);
                        const html = String(args.html);
                        let id: string;
                        if (args.id) {
                            id = find(args.id).id;
                            this.store.updateArtefact(id, {
                                title,
                                html,
                                updatedAt: Date.now(),
                            });
                        } else
                            id = this.store.addArtefact(
                                session.id,
                                title,
                                html,
                            );
                        this.changed("artefacts");
                        return JSON.stringify({ id, title });
                    },
                },
                {
                    ...grant,
                    name: "artefact_read",
                    label: "Read artefact",
                    description:
                        "Read an artefact's HTML and the data it saved. Without `id`, list the artefacts.",
                    parameters: objectSchema({ id: text("The artefact") }),
                    run: async (args) => {
                        if (!args.id)
                            return JSON.stringify(
                                this.store
                                    .artefacts()
                                    .map(({ id, title }) => ({ id, title })),
                            );
                        const { title, html, state } = find(args.id);
                        return JSON.stringify({
                            title,
                            html,
                            state: state
                                ? (JSON.parse(state) as unknown)
                                : null,
                        });
                    },
                },
            ],
        };
    }

    /** The user's own tools: what `kuma run` runs. */
    private localTools(): HostedConnector {
        const tools = readLocalTools(paths.tools).filter((t) => t.enabled);
        const params = {
            type: "array",
            items: objectSchema(
                {
                    name: text("Lowercase name"),
                    description: text("What it is"),
                    required: { type: "boolean" },
                },
                ["name", "description", "required"],
            ),
        };
        return {
            info: {
                id: "local",
                type: "local",
                name: "Kuma CLI",
                description: "Your own tools",
                status: "ready",
                detail: null,
                removable: false,
                tools: [
                    {
                        name: "create-tool",
                        label: "Suggest tools",
                        description: "You review them before they can run",
                        defaultMode: "on",
                    },
                    ...tools.map((tool) => ({
                        name: tool.name,
                        label: tool.name,
                        description: tool.description,
                        defaultMode: "ask" as const,
                    })),
                ],
            },
            tools: [
                {
                    name: "create_tool",
                    label: "Suggest a tool",
                    description:
                        "Write a reusable tool for the user, as a script. Each parameter is an environment variable of the same name (dashes become underscores), and also a `--name value` argument. It prints its result. The user reviews it before it can be used.",
                    parameters: objectSchema(
                        {
                            name: text("Lowercase letters, digits and dashes"),
                            description: text("What it does, in a sentence"),
                            params,
                            script: text("The script, starting with #!"),
                        },
                        ["name", "description", "params", "script"],
                    ),
                    grants: ["create-tool"],
                    grantFor: () => "create-tool",
                    describe: (args) => String(args.script),
                    run: async (args) => {
                        const name = String(args.name);
                        if (
                            TOOL_NAME.test(name) &&
                            readLocalTools(paths.tools).some(
                                (t) => t.name === name,
                            )
                        )
                            throw new Error("A tool with this name exists");
                        writeLocalTool(paths.tools, {
                            name,
                            description: String(args.description),
                            params: args.params as never,
                            script: String(args.script),
                            enabled: false,
                            author: "agent",
                        });
                        this.changed("localTools");
                        return "Saved. The user has to turn it on in Connectors before it can be used.";
                    },
                },
                ...tools.map((tool) => ({
                    name: `kuma_${tool.name.replaceAll("-", "_")}`,
                    label: tool.name,
                    description: tool.description,
                    parameters: objectSchema(
                        Object.fromEntries(
                            tool.params.map((p) => [
                                p.name,
                                text(p.description),
                            ]),
                        ),
                        tool.params
                            .filter((p) => p.required)
                            .map((p) => p.name),
                    ),
                    grants: [tool.name],
                    grantFor: () => tool.name,
                    describe: (args: Record<string, unknown>) =>
                        [
                            "kuma run",
                            tool.name,
                            ...toArguments(tool, args),
                        ].join(" "),
                    run: (
                        args: Record<string, unknown>,
                        { folder, signal }: ToolContext,
                    ) =>
                        runCommand(
                            join(paths.tools, tool.name, "run"),
                            toArguments(tool, args),
                            {
                                cwd: folder,
                                signal,
                                env: toVariables(tool, args),
                            },
                        ),
                })),
            ],
        };
    }

    /** Skills and memory: granted by the profile itself, never asked about. */
    private ownTools(profile: Profile): HostedTool[] {
        const always = {
            grants: [],
            grantFor: () => "",
            describe: () => "",
        };
        const tools: HostedTool[] = [];
        if (this.skills.list().some((s) => hasSkill(profile, s.name)))
            tools.push({
                ...always,
                name: "skill",
                label: "Skill",
                description:
                    "Load a skill's instructions, before doing what it is about.",
                parameters: objectSchema({ name: text("The skill") }, ["name"]),
                run: async (args) => {
                    const name = String(args.name);
                    if (!hasSkill(profile, name))
                        throw new Error("Not allowed in this profile.");
                    const files = this.skills.files(name);
                    return [
                        this.skills.read(name).content,
                        files.length > 0
                            ? `\nFiles of this skill:\n${files.join("\n")}`
                            : "",
                    ].join("\n");
                },
            });
        if (profile.memory)
            tools.push(
                {
                    ...always,
                    name: "remember",
                    label: "Remember",
                    description:
                        "Keep one fact for the next sessions: something lasting the user said about themself, their life or how they like things done.",
                    parameters: objectSchema({ fact: text("One sentence") }, [
                        "fact",
                    ]),
                    run: async (args) => {
                        const id = this.store.addMemory(
                            profile.id,
                            String(args.fact).slice(0, 1000),
                        );
                        this.changed("memories");
                        return `Kept as ${id}`;
                    },
                },
                {
                    ...always,
                    name: "forget",
                    label: "Forget",
                    description: "Delete a remembered fact, by its id.",
                    parameters: objectSchema({ id: text("Its id") }, ["id"]),
                    run: async (args) => {
                        if (
                            !this.store.deleteMemory(
                                String(args.id),
                                profile.id,
                            )
                        )
                            throw new Error("No such memory");
                        this.changed("memories");
                        return "Forgotten";
                    },
                },
            );
        return tools;
    }
}
