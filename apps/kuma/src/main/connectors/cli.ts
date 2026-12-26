/**
 * Accesses run through a CLI: a GitHub account, a cluster, or a CLI with its
 * keys. The user sets each one up here, and its secrets are given to that CLI
 * alone, for the time of a call. Nothing comes from this computer's logins.
 */
import { repositoryName } from "#shared/access";
import { providerOfBinary } from "#shared/connector-providers";
import type {
    AccessKind,
    Connector,
    KubeContext,
    NewCliConnector,
    NewKubernetesConnector,
} from "#shared/types";
import {
    accessSync,
    constants,
    mkdirSync,
    rmSync,
    writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { realPath } from "../grants";
import { protectedPaths, startupPaths } from "../laptop-logins";
import { passingFolder, paths } from "../paths";
import type { ProgramName } from "../programs";
import { ensureProgram, programFolder } from "../programs";
import { sandboxProfile, writeProfile } from "../sandbox";
import type { Store, StoredConnector } from "../store";
import type { CommandTool } from "./cli-commands";
import {
    commandTool,
    CUSTOM_TOOLS,
    GITHUB_TOOLS,
    KUBERNETES_TOOLS,
    toolsOf,
} from "./cli-commands";
import { ghLogin, GithubSignIn, githubUser } from "./github-sign-in";
import { keepContext, listContexts, splitLogin } from "./kubeconfig";
import type { GitSetting } from "./repositories";
import { checkGh, checkGit, unsafeSetting } from "./repositories";
import { NO_OUTPUT, runCommand } from "./run-command";
import type { HostedConnector, HostedTool, ToolContext } from "./types";
import { objectSchema } from "./types";

type StoredAccess =
    | { kind: "github"; login: string; userId: number }
    | { kind: "kubernetes"; context: string; server: string }
    | { kind: "custom"; binary: string };

/** What would hand over the login itself, or run something else with it. */
const REFUSED: Record<string, string[]> = {
    gh: ["auth", "config", "extension", "alias"],
    kubectl: ["config", "plugin", "proxy"],
    git: ["credential", "config"],
};

const TOOLS: Record<AccessKind, CommandTool[]> = {
    github: GITHUB_TOOLS,
    kubernetes: KUBERNETES_TOOLS,
    custom: CUSTOM_TOOLS,
};

/** The only git commands that need the account. */
const GIT_REMOTE = ["push", "pull", "fetch", "clone", "ls-remote"];

/** Why a command never runs, whatever the profile grants. */
export const refusal = (binary: string, args: string[]): string | null => {
    const refused = REFUSED[binary];
    if (!refused) return null;
    const first = args[0] ?? "";
    // With options first, what the command is can't be told.
    if (first.startsWith("-") && first !== "--version")
        return `Put the ${binary} command first, and its options after.`;
    return refused.some((r) => first === r || first.startsWith(`${r}-`))
        ? `${binary} ${first} isn't available: Kuma holds this login.`
        : null;
};

const findBinary = (name: string): string | null => {
    for (const folder of (process.env.PATH ?? "").split(delimiter)) {
        if (!folder) continue;
        const path = join(folder, name);
        try {
            accessSync(path, constants.X_OK);
            return path;
        } catch {
            // Not in this folder.
        }
    }
    return null;
};

const slug = (name: string): string =>
    name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "")
        .slice(0, 30);

const argsOf = (args: Record<string, unknown>): string[] =>
    Array.isArray(args.args) ? args.args.map(String) : [];

type CallContext = Pick<ToolContext, "folder" | "signal" | "grant">;

/** What `git config --list --show-scope -z` prints, without Kuma's own. */
const parseSettings = (output: string): GitSetting[] => {
    const parts = output.split("\0");
    const settings: GitSetting[] = [];
    for (let i = 0; i + 1 < parts.length; i += 2) {
        const [key = "", ...value] = parts[i + 1]!.split("\n");
        if (parts[i] !== "command") settings.push([key, value.join("\n")]);
    }
    return settings;
};

const BASE_ENV = ["LANG", "TMPDIR", "USER", "LOGNAME"];

export class CliConnectors {
    private readonly signIn = new GithubSignIn();
    /** Why an access stopped working, by connector. */
    private readonly failures = new Map<string, string>();

    constructor(
        private readonly store: Store,
        private readonly changed: () => void,
    ) {}

    list(): HostedConnector[] {
        return this.stored().map((stored) => this.build(stored));
    }

    /** Asks GitHub whether each account still works, in the background. */
    refreshAccounts() {
        for (const stored of this.stored()) {
            if (this.access(stored).kind !== "github") continue;
            const token = this.store.secret(`${stored.id}:token`);
            if (!token) continue;
            githubUser(token).then(
                () => this.failures.delete(stored.id),
                (error: Error) => {
                    // Being offline says nothing about the account.
                    if (!/HTTP 401/.test(error.message)) return;
                    this.failures.set(stored.id, "Signed out by GitHub");
                    this.changed();
                },
            );
        }
    }

    // ---- setting up --------------------------------------------------------

    startGithub = () => this.signIn.start();
    cancelGithub = () => this.signIn.cancel();

    /** Adds the account once the user is through, or renews it. */
    async finishGithub(): Promise<string> {
        const { login, userId, token } = await this.signIn.finish();
        // Both are used together: git's download needn't wait for a first push.
        void ensureProgram("git").catch(() => undefined);
        const known = this.stored().find((c) => {
            const access = this.access(c);
            return access.kind === "github" && access.userId === userId;
        });
        const id =
            known?.id ??
            this.store.addConnector({
                type: "cli",
                name: `GitHub ${login}`,
                config: { kind: "github", login, userId },
            });
        this.store.setSecret(`${id}:token`, token);
        this.failures.delete(id);
        this.changed();
        return id;
    }

    listContexts = (kubeconfig: string): Promise<KubeContext[]> =>
        listContexts(kubeconfig);

    async addKubernetes(input: NewKubernetesConnector): Promise<string> {
        const { kubeconfig, server } = await keepContext(
            input.kubeconfig,
            input.context,
            input.token?.trim() || undefined,
        );
        const id = this.store.addConnector({
            type: "cli",
            name: input.name.trim() || input.context,
            config: { kind: "kubernetes", context: input.context, server },
        });
        this.store.setSecret(`${id}:kubeconfig`, kubeconfig);
        try {
            // Answers only someone the cluster knows.
            await this.run(this.find(id), "kubectl", ["auth", "whoami"], {
                folder: this.home(id),
                signal: AbortSignal.timeout(15_000),
            });
        } catch (error) {
            this.remove(id);
            this.store.deleteConnector(id);
            throw new Error(
                `The cluster didn't let Kuma in: ${(error as Error).message
                    .replace(/\nExited with code \d+$/, "")
                    .split("\n")
                    .at(-1)!
                    .replace(/^error: /, "")}`,
                { cause: error },
            );
        }
        this.changed();
        return id;
    }

    addCustom({ name, binary, env }: NewCliConnector): string {
        if (!/^[\w.-]+$/.test(binary))
            throw new Error("Enter the command's name, without a path");
        if (["gh", "git", "kubectl"].includes(binary))
            throw new Error(`Add ${binary} with its own button`);
        for (const key of Object.keys(env))
            if (!/^[A-Za-z_]\w*$/.test(key))
                throw new Error(`${key} isn't a variable's name`);
        const id = this.store.addConnector({
            type: "cli",
            name,
            config: { kind: "custom", binary },
        });
        this.store.setSecret(`${id}:env`, JSON.stringify(env));
        this.changed();
        return id;
    }

    remove(id: string) {
        rmSync(join(paths.accesses, id), { recursive: true, force: true });
        this.failures.delete(id);
    }

    /** Who commits from a session's terminal are by, for this account. */
    static identity(info: { login: string; userId: number }) {
        return {
            name: info.login,
            email: `${info.userId}+${info.login}@users.noreply.github.com`,
        };
    }

    /** The repositories an account reaches, the last pushed to first. */
    async repositories(id: string): Promise<string[]> {
        const stored = this.find(id);
        if (this.access(stored).kind !== "github")
            throw new Error("This isn't a GitHub account");
        const output = await this.run(
            stored,
            "gh",
            [
                "api",
                "user/repos?per_page=100&sort=pushed",
                "--paginate",
                "--jq",
                ".[].full_name",
            ],
            { folder: this.home(id), signal: AbortSignal.timeout(30_000) },
        );
        return output.split("\n").flatMap((line) => repositoryName(line) ?? []);
    }

    githubAccount(id: string): { login: string; userId: number } | null {
        const stored = this.stored().find((c) => c.id === id);
        const access = stored && this.access(stored);
        return access?.kind === "github" ? access : null;
    }

    /**
     * Git for the window, which only looks. In the sandbox too: a repository's
     * settings, which a session may have written, can have git run a program.
     */
    look = async (folder: string, args: string[]): Promise<string> => {
        const git = await ensureProgram("git");
        const home = this.home("look");
        const output = await runCommand(
            git,
            [
                "-c",
                "core.fsmonitor=false",
                "-c",
                "core.quotePath=false",
                ...args,
            ],
            {
                cwd: folder,
                signal: AbortSignal.timeout(20_000),
                maxOutput: 5_000_000,
                onlyOutput: true,
                env: {
                    HOME: home,
                    PATH: "/usr/bin:/bin",
                    ...gitEnv(git, { name: "Kuma", email: "" }),
                    // Leaves the index to the commands of the session.
                    GIT_OPTIONAL_LOCKS: "0",
                },
                sandboxFile: this.writeSandbox(
                    join(paths.runtime, "look.sb"),
                    home,
                ),
            },
        );
        return output === NO_OUTPUT ? "" : output;
    };

    // ---- calls -------------------------------------------------------------

    /**
     * Refuses what the profile keeps this access from. Returns the repository
     * gh has to work on, when the profile lists some.
     */
    private async check(
        stored: StoredConnector,
        binary: string,
        args: string[],
        { folder, signal, grant }: CallContext,
    ): Promise<{ limited: boolean; repository?: string }> {
        const refused = refusal(binary, args);
        if (refused) throw new Error(refused);
        const access = this.access(stored);
        const repositories = grant?.repositories;
        const limited = repositories !== undefined;
        if (access.kind !== "github") return { limited };
        const signsIn = binary === "git" && GIT_REMOTE.includes(args[0] ?? "");
        if (!signsIn && !(limited && binary === "gh")) return { limited };

        const git = await ensureProgram("git");
        const settings = parseSettings(
            await runCommand(git, ["config", "--list", "--show-scope", "-z"], {
                cwd: folder,
                signal,
                env: {
                    HOME: this.home(stored.id),
                    ...gitEnv(git, CliConnectors.identity(access)),
                },
            }),
        );
        if (signsIn) {
            const unsafe = unsafeSetting(settings);
            if (unsafe)
                throw new Error(
                    `This repository sets ${unsafe}, which could give the login away. The user can remove it.`,
                );
            if (repositories) checkGit(repositories, args, settings);
            return { limited };
        }
        const { access: needed } = commandTool(GITHUB_TOOLS, binary, args);
        return {
            limited,
            repository: checkGh(repositories!, args, needed, settings),
        };
    }

    private async run(
        stored: StoredConnector,
        binary: string,
        args: string[],
        context: CallContext,
    ): Promise<string> {
        const { limited, repository } = await this.check(
            stored,
            binary,
            args,
            context,
        );
        const home = this.home(stored.id);
        const env: NodeJS.ProcessEnv = {
            HOME: home,
            PATH: "/usr/bin:/bin:/usr/sbin:/sbin",
            NO_COLOR: "1",
        };
        for (const name of BASE_ENV)
            if (process.env[name]) env[name] = process.env[name];

        // The login, for this call alone: only its sandbox opens the folder.
        const folder = passingFolder();
        const program = await this.prepare(stored, binary, args, {
            env,
            folder,
            limited,
            repository,
        }).catch((error: Error) => {
            rmSync(folder, { recursive: true, force: true });
            throw error;
        });
        try {
            return await runCommand(program, args, {
                cwd: context.folder,
                signal: context.signal,
                env,
                sandboxFile: this.writeSandbox(
                    join(folder, "profile"),
                    home,
                    folder,
                ),
            });
        } finally {
            rmSync(folder, { recursive: true, force: true });
        }
    }

    /** Finds the program, and gives it its login in `env` and `folder`. */
    private async prepare(
        stored: StoredConnector,
        binary: string,
        args: string[],
        {
            env,
            folder,
            limited,
            repository,
        }: {
            env: NodeJS.ProcessEnv;
            folder: string;
            limited: boolean;
            repository: string | undefined;
        },
    ): Promise<string> {
        const access = this.access(stored);
        let program: string;
        if (access.kind === "custom") {
            const found = findBinary(access.binary);
            if (!found) throw new Error(`${access.binary} isn't installed`);
            program = found;
            env.PATH = process.env.PATH;
            // mise's shims look for their settings in the home folder.
            env.MISE_CONFIG_DIR = join(homedir(), ".config", "mise");
            env.MISE_DATA_DIR = join(homedir(), ".local", "share", "mise");
            Object.assign(
                env,
                JSON.parse(this.store.secret(`${stored.id}:env`) ?? "{}"),
            );
        } else {
            program = await ensureProgram(binary as ProgramName);
            if (access.kind === "kubernetes") {
                env.KUBECONFIG = join(folder, "kubeconfig");
                const loginFile = join(folder, "login");
                const { file, login } = splitLogin(
                    this.secret(`${stored.id}:kubeconfig`),
                    loginFile,
                );
                writeFileSync(env.KUBECONFIG, file, { mode: 0o600 });
                writeFileSync(loginFile, login, { mode: 0o600 });
            } else {
                const token = this.secret(`${stored.id}:token`);
                const git = await ensureProgram("git");
                Object.assign(env, gitEnv(git, CliConnectors.identity(access)));
                if (binary === "gh")
                    Object.assign(env, {
                        PATH: `${dirname(git)}:${env.PATH}`,
                        ...ghLogin(folder, token),
                        GH_PAGER: "cat",
                        GH_PROMPT_DISABLED: "1",
                        GH_NO_UPDATE_NOTIFIER: "1",
                        ...(repository && { GH_REPO: repository }),
                    });
                else {
                    // A repository's hooks may need the user's programs.
                    env.PATH = `${dirname(git)}:${process.env.PATH ?? ""}`;
                    if (GIT_REMOTE.includes(args[0] ?? "")) {
                        const file = join(folder, "token");
                        writeFileSync(file, token, { mode: 0o600 });
                        Object.assign(env, gitAccount(env, file, limited));
                    }
                }
            }
        }
        return program;
    }

    /** What a CLI starts is kept from the rest, like a session's terminal. */
    private writeSandbox(
        file: string,
        home: string,
        ...others: string[]
    ): string | null {
        if (process.platform !== "darwin") return null;
        const profile = sandboxProfile({
            protectedPaths: protectedPaths(),
            startupPaths: startupPaths(),
            readablePaths: (["gh", "git", "kubectl"] as const).map((name) =>
                realPath(programFolder(name)),
            ),
            allowedPaths: [home, paths.workspaces, ...others].map(realPath),
        });
        writeProfile(file, profile);
        return file;
    }

    // ---- what is kept ------------------------------------------------------

    private stored(): StoredConnector[] {
        return this.store.connectors().filter((c) => c.type === "cli");
    }

    private find(id: string): StoredConnector {
        const connector = this.stored().find((c) => c.id === id);
        if (!connector) throw new Error("Unknown connector");
        return connector;
    }

    private access(stored: StoredConnector): StoredAccess {
        const config = stored.config as Partial<StoredAccess>;
        // Added before Kuma kept accesses of its own.
        return { kind: "custom", ...config } as StoredAccess;
    }

    private secret(key: string): string {
        const value = this.store.secret(key);
        if (!value) throw new Error("This access has to be set up again.");
        return value;
    }

    private home(id: string): string {
        const folder = join(paths.accesses, id);
        mkdirSync(folder, { recursive: true, mode: 0o700 });
        return folder;
    }

    private build(stored: StoredConnector): HostedConnector {
        const access = this.access(stored);
        const kind: AccessKind = access.kind;
        const commands = TOOLS[kind];
        const missing =
            access.kind === "custom" && findBinary(access.binary) === null;
        const failure =
            this.failures.get(stored.id) ??
            (missing ? "Not installed on this computer" : null);

        const binaries =
            access.kind === "github"
                ? ["gh", "git"]
                : [access.kind === "kubernetes" ? "kubectl" : access.binary];
        const suffix = slug(
            access.kind === "github" ? access.login : stored.name,
        );
        const info: Connector = {
            id: stored.id,
            type: "cli",
            kind,
            name: stored.name,
            description: binaries.join(", "),
            tools: commands.map(({ commands: _, ...tool }) => tool),
            status: !failure
                ? "ready"
                : access.kind === "github"
                  ? "sign-in"
                  : "error",
            detail:
                failure ??
                (access.kind === "github"
                    ? access.login
                    : access.kind === "kubernetes"
                      ? new URL(access.server).host
                      : access.binary),
            removable: true,
            provider:
                access.kind === "custom"
                    ? (providerOfBinary(access.binary)?.id ?? null)
                    : access.kind,
            account:
                access.kind === "github"
                    ? access.login
                    : access.kind === "kubernetes"
                      ? new URL(access.server).host
                      : null,
        };
        const about =
            access.kind === "github"
                ? ` as ${access.login} on GitHub`
                : access.kind === "kubernetes"
                  ? ` on the cluster ${stored.name}`
                  : ` for ${stored.name}`;
        return {
            info,
            tools: failure
                ? []
                : binaries.map((binary): HostedTool => {
                      return {
                          name: `${binary.replace(/[^a-zA-Z0-9_-]/g, "_")}_${suffix}`.slice(
                              0,
                              64,
                          ),
                          label: `${binary}: ${access.kind === "github" ? access.login : stored.name}`,
                          description: `Run ${binary}${about}, already signed in. This access only works here, not in a terminal. Pass the arguments one by one, without a shell: no pipes, no quotes.`,
                          parameters: objectSchema(
                              {
                                  args: {
                                      type: "array",
                                      items: { type: "string" },
                                      description: `Arguments after "${binary}"`,
                                  },
                              },
                              ["args"],
                          ),
                          grants: toolsOf(commands, binary).map((t) => t.name),
                          grantFor: (args) =>
                              commandTool(commands, binary, argsOf(args)).name,
                          check: (args, context) =>
                              this.check(stored, binary, argsOf(args), context),
                          describe: (args) =>
                              [binary, ...argsOf(args)].join(" "),
                          run: (args, context) =>
                              this.run(stored, binary, argsOf(args), context),
                      };
                  }),
        };
    }
}

/** Git with nothing of this computer's settings, and the account's name. */
const gitEnv = (
    git: string,
    identity: { name: string; email: string },
): NodeJS.ProcessEnv => {
    const root = join(dirname(git), "..");
    return {
        GIT_EXEC_PATH: join(root, "libexec", "git-core"),
        GIT_TEMPLATE_DIR: join(root, "share", "git-core", "templates"),
        GIT_CONFIG_NOSYSTEM: "1",
        GIT_TERMINAL_PROMPT: "0",
        GIT_PAGER: "cat",
        GIT_AUTHOR_NAME: identity.name,
        GIT_AUTHOR_EMAIL: identity.email,
        GIT_COMMITTER_NAME: identity.name,
        GIT_COMMITTER_EMAIL: identity.email,
    };
};

/** Signs git in to GitHub for one command, and runs none of the hooks. */
const gitAccount = (
    env: NodeJS.ProcessEnv,
    tokenFile: string,
    limited: boolean,
): NodeJS.ProcessEnv => {
    const settings = [
        // Its submodules may be repositories the profile doesn't list.
        ...(limited
            ? [
                  ["fetch.recurseSubmodules", "false"],
                  ["submodule.recurse", "false"],
                  ["push.recurseSubmodules", "no"],
              ]
            : []),
        // An empty one forgets those the repository sets.
        ["credential.helper", ""],
        ["credential.https://github.com.helper", ""],
        [
            "credential.https://github.com.helper",
            '!f() { test "$1" = get && echo username=x-access-token && echo "password=$(/bin/cat "$KUMA_GITHUB_LOGIN")"; }; f',
        ],
        ["url.https://github.com/.insteadOf", "git@github.com:"],
        ["url.https://github.com/.insteadOf", "ssh://git@github.com/"],
        ["core.hooksPath", "/dev/null"],
        ["core.fsmonitor", "false"],
    ];
    return {
        ...env,
        GIT_ALLOW_PROTOCOL: "https",
        KUMA_GITHUB_LOGIN: tokenFile,
        GIT_CONFIG_COUNT: String(settings.length),
        ...Object.fromEntries(
            settings.flatMap(([key, value], i) => [
                [`GIT_CONFIG_KEY_${i}`, key],
                [`GIT_CONFIG_VALUE_${i}`, value],
            ]),
        ),
    };
};
