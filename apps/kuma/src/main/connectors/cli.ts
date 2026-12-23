import type { Connector, ConnectorTool, NewCliConnector } from "#shared/types";
import { accessSync, constants } from "node:fs";
import { delimiter, join } from "node:path";
import { expandHome } from "../paths";
import type { StoredConnector } from "../store";
import { runCommand } from "./run-command";
import type { HostedConnector } from "./types";
import { objectSchema } from "./types";

interface CliDefinition {
    binary: string;
    name: string;
    description: string;
    credentialPaths: string[];
    /** Commands that only look, as the first words of the arguments. */
    readOnly: string[];
    /** Prints the account it is signed in to. */
    account?: string[];
}

export const CLI_CATALOG: CliDefinition[] = [
    {
        binary: "git",
        name: "Git",
        description: "Repositories, commits and branches",
        credentialPaths: ["~/.ssh", "~/.git-credentials"],
        readOnly: [
            "status",
            "log",
            "diff",
            "show",
            "blame",
            "ls-files",
            "rev-parse",
            "describe",
        ],
    },
    {
        binary: "gh",
        name: "GitHub",
        description: "Issues, pull requests and workflows",
        credentialPaths: ["~/.config/gh"],
        readOnly: [
            "issue list",
            "issue view",
            "issue status",
            "pr list",
            "pr view",
            "pr status",
            "pr checks",
            "pr diff",
            "run list",
            "run view",
            "repo list",
            "repo view",
            "release list",
            "release view",
            "search",
            "status",
        ],
        account: ["api", "user", "--jq", ".login"],
    },
    {
        binary: "kubectl",
        name: "Kubernetes",
        description: "Clusters, workloads and logs",
        credentialPaths: ["~/.kube"],
        readOnly: [
            "get",
            "describe",
            "logs",
            "top",
            "events",
            "explain",
            "version",
            "api-resources",
            "config current-context",
            "config get-contexts",
        ],
        account: ["config", "current-context"],
    },
    {
        binary: "docker",
        name: "Docker",
        description: "Containers and images",
        credentialPaths: ["~/.docker", "/var/run/docker.sock"],
        readOnly: ["ps", "images", "logs", "inspect", "version", "info"],
        account: ["context", "show"],
    },
    {
        binary: "aws",
        name: "AWS",
        description: "Amazon Web Services",
        credentialPaths: ["~/.aws"],
        readOnly: ["sts get-caller-identity"],
        account: ["configure", "list-profiles"],
    },
    {
        binary: "gcloud",
        name: "Google Cloud",
        description: "Google Cloud projects",
        credentialPaths: ["~/.config/gcloud"],
        readOnly: ["projects list", "config list"],
        account: ["config", "get-value", "account"],
    },
    {
        binary: "op",
        name: "1Password",
        description: "Vaults and items",
        credentialPaths: ["~/.config/op"],
        readOnly: [],
    },
];

/** Options that make a command that looks do something else. */
const ACTING_OPTION =
    /^(--output(=|$)|-o.*\/|--ext-diff|--textconv|--raw|--kubeconfig|--web|-w$)/;

/** Whether these arguments only look. Anything unknown counts as a change. */
export const isReadOnly = (readOnly: string[], args: string[]): boolean => {
    // `--output=yaml` prints: only a file name after it writes one.
    const acting = args.some(
        (arg) =>
            ACTING_OPTION.test(arg) &&
            !/^--output=(json|yaml|wide|name)$/.test(arg),
    );
    if (acting) return false;
    // A secret is an account's, not something to look at in passing.
    if (args.some((arg) => /^secrets?([/.,]|$)|,secrets?([/.,]|$)/i.test(arg)))
        return false;
    return readOnly.some((command) =>
        command.split(" ").every((word, i) => args[i] === word),
    );
};

export const findBinary = (name: string): string | null => {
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

const definitionOf = (stored: StoredConnector): CliDefinition => {
    const config = stored.config as Omit<NewCliConnector, "name">;
    return {
        ...config,
        name: stored.name,
        description: "",
        readOnly: [],
    };
};

export interface CliConnector extends HostedConnector {
    binary: string;
    credentialPaths: string[];
}

export class CliConnectors {
    private readonly accounts = new Map<string, string | null>();

    constructor(private readonly changed: () => void) {}

    /** The known CLIs installed here, then the ones the user added. */
    list(stored: StoredConnector[]): CliConnector[] {
        const known = CLI_CATALOG.filter((cli) => findBinary(cli.binary)).map(
            (cli) => this.build(`cli-${cli.binary}`, cli, false),
        );
        const added = stored
            .filter((c) => c.type === "cli")
            .map((c) => this.build(c.id, definitionOf(c), true));
        return [...known, ...added];
    }

    /** Asks each CLI which account it is signed in to, in the background. */
    refreshAccounts() {
        for (const cli of CLI_CATALOG) {
            if (!cli.account || !findBinary(cli.binary)) continue;
            runCommand(cli.binary, cli.account, {
                cwd: expandHome("~"),
                signal: AbortSignal.timeout(10_000),
            })
                .then((out) => out.trim().split("\n")[0] || null)
                .catch(() => null)
                .then((account) => {
                    this.accounts.set(cli.binary, account);
                    this.changed();
                });
        }
    }

    private build(
        id: string,
        cli: CliDefinition,
        removable: boolean,
    ): CliConnector {
        const installed = findBinary(cli.binary) !== null;
        const change: ConnectorTool = {
            name: "change",
            label: cli.readOnly.length > 0 ? "Everything else" : "Run",
            description: `Any ${cli.binary} command`,
            defaultMode: "ask",
        };
        const tools: ConnectorTool[] =
            cli.readOnly.length > 0
                ? [
                      {
                          name: "read",
                          label: "Read",
                          description: cli.readOnly.join(", "),
                          defaultMode: "on",
                      },
                      change,
                  ]
                : [change];
        const checked = this.accounts.has(cli.binary);
        const account = this.accounts.get(cli.binary) ?? null;
        const info: Connector = {
            id,
            type: "cli",
            name: cli.name,
            description: cli.description || cli.binary,
            tools,
            status: !installed
                ? "error"
                : checked && !account
                  ? "sign-in"
                  : "ready",
            detail: installed ? account : "Not installed",
            removable,
        };
        return {
            info,
            binary: cli.binary,
            credentialPaths: cli.credentialPaths.map(expandHome),
            tools: installed
                ? [
                      {
                          name: cli.binary.replace(/[^a-zA-Z0-9_-]/g, "_"),
                          label: cli.name,
                          description: `Run the ${cli.binary} CLI, already signed in. Pass its arguments one by one, without a shell: no pipes, no quotes.`,
                          parameters: objectSchema(
                              {
                                  args: {
                                      type: "array",
                                      items: { type: "string" },
                                      description: `Arguments after "${cli.binary}"`,
                                  },
                              },
                              ["args"],
                          ),
                          grants: tools.map((t) => t.name),
                          grantFor: (args) =>
                              isReadOnly(cli.readOnly, argsOf(args))
                                  ? "read"
                                  : "change",
                          describe: (args) =>
                              [cli.binary, ...argsOf(args)].join(" "),
                          run: (args, { folder, signal }) =>
                              runCommand(cli.binary, argsOf(args), {
                                  cwd: folder,
                                  signal,
                                  env: {
                                      GIT_TERMINAL_PROMPT: "0",
                                      GIT_PAGER: "cat",
                                      GH_PAGER: "cat",
                                      GH_PROMPT_DISABLED: "1",
                                      NO_COLOR: "1",
                                  },
                              }),
                      },
                  ]
                : [],
        };
    }
}

const argsOf = (args: Record<string, unknown>): string[] =>
    Array.isArray(args.args) ? args.args.map(String) : [];
