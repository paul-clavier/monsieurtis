/**
 * The commands of the accesses Kuma knows, in the packages a profile grants.
 * Pure: everything here is tested.
 */
import type { ConnectorTool } from "#shared/types";

export interface CommandTool extends ConnectorTool {
    /** First words, with the program's name. None: any command no other has. */
    commands: string[];
}

const read = (
    name: string,
    label: string,
    commands: string[],
    description = commands.join(", "),
): CommandTool => ({
    name,
    label,
    description,
    commands,
    access: "read",
    defaultMode: "on",
});

const write = (
    name: string,
    label: string,
    commands: string[],
    description = commands.join(", "),
): CommandTool => ({
    name,
    label,
    description,
    commands,
    access: "write",
    defaultMode: "ask",
});

export const GITHUB_TOOLS: CommandTool[] = [
    read("history", "Local history", [
        "git status",
        "git log",
        "git diff",
        "git show",
        "git blame",
        "git ls-files",
        "git rev-parse",
        "git describe",
    ]),
    read("download", "Download code", [
        "git clone",
        "git fetch",
        "git ls-remote",
    ]),
    read("repositories", "Repositories", [
        "gh repo list",
        "gh repo view",
        "gh repo read-file",
        "gh repo read-dir",
        "gh release list",
        "gh release view",
        "gh label list",
    ]),
    read("issues", "Issues", [
        "gh issue list",
        "gh issue view",
        "gh issue status",
    ]),
    read("pull-requests", "Pull requests", [
        "gh pr list",
        "gh pr view",
        "gh pr status",
        "gh pr checks",
        "gh pr diff",
    ]),
    read("workflows", "Workflow runs", [
        "gh run list",
        "gh run view",
        "gh workflow list",
        "gh workflow view",
    ]),
    read("search", "Search", ["gh search", "gh status"]),
    write("commit", "Commit and branch", [
        "git add",
        "git commit",
        "git switch",
        "git checkout",
        "git branch",
        "git merge",
        "git rebase",
        "git pull",
        "git restore",
        "git stash",
        "git tag",
    ]),
    write("push", "Push", ["git push"]),
    write(
        "change-issues",
        "Change issues",
        ["gh issue"],
        "Create, edit, comment, close",
    ),
    write(
        "change-pull-requests",
        "Change pull requests",
        ["gh pr"],
        "Create, edit, comment, review, close",
    ),
    write("merge", "Merge pull requests", ["gh pr merge"]),
    write(
        "change-workflows",
        "Run workflows",
        ["gh run", "gh workflow"],
        "Start, stop, run again",
    ),
    write(
        "release",
        "Publish releases",
        ["gh release"],
        "Create, edit, delete",
    ),
    write("change", "Everything else", [], "Any other gh or git command"),
];

export const KUBERNETES_TOOLS: CommandTool[] = [
    read("get", "get", ["kubectl get"], "List resources, except secrets"),
    read(
        "describe",
        "describe",
        ["kubectl describe"],
        "A resource in detail, except secrets",
    ),
    read("logs", "logs", ["kubectl logs"], "What containers print"),
    read("events", "events", ["kubectl events"], "What happened lately"),
    read("top", "top", ["kubectl top"], "Processor and memory in use"),
    read(
        "about",
        "explain, version",
        ["kubectl explain", "kubectl version", "kubectl api-resources"],
        "What the cluster knows",
    ),
    write("secrets", "Secrets", [], "get and describe, on secrets"),
    write(
        "apply",
        "apply, edit",
        [
            "kubectl apply",
            "kubectl create",
            "kubectl edit",
            "kubectl patch",
            "kubectl replace",
            "kubectl set",
            "kubectl label",
            "kubectl annotate",
        ],
        "Create and change resources",
    ),
    write(
        "rollout",
        "rollout, scale",
        ["kubectl rollout", "kubectl scale", "kubectl autoscale"],
        "Restart, undo, resize",
    ),
    write(
        "exec",
        "exec, run",
        [
            "kubectl exec",
            "kubectl run",
            "kubectl cp",
            "kubectl attach",
            "kubectl debug",
            "kubectl port-forward",
        ],
        "Commands and files inside containers",
    ),
    write("delete", "delete", ["kubectl delete"], "Remove resources"),
    write("change", "Everything else", [], "Any other kubectl command"),
];

export const CUSTOM_TOOLS: CommandTool[] = [
    write("change", "Run", [], "Any command"),
];

/** Options that make a command that looks do something else. */
const ACTING: Record<string, RegExp> = {
    git: /^--(ou|ext|text)/,
    gh: /^(--web|-w$|--hostname|--output|-o|--clobber)/,
    kubectl:
        /^(--output(=(?!(json|yaml|wide|name)$)|$)|-o.*\/|--raw|--kubeconfig|--server|-s|--token|--insecure-skip-tls-verify)/,
};

/** What a download may be given: anything else could run a program. */
const DOWNLOAD_OPTION =
    /^(--depth(=\d+)?|--branch(=.+)?|-b|--single-branch|--no-tags|--tags|-t|--prune|-p|--unshallow|--heads|--refs|--symref|--bare|--no-checkout|-n|-q|--quiet|-v|--verbose|--filter=[\w:=]+)$/;

/** Outside the folder the session works in. */
const ELSEWHERE = /^[/~]|(^|\/)\.\.(\/|$)/;

const SECRET = /(^|,)secrets?([/.,]|$)/i;

const wordsMatch = (command: string, words: string[]) =>
    command.split(" ").every((word, i) => words[i] === word);

/** The longest command of `tools` these words start with. */
const toolOf = (
    tools: CommandTool[],
    words: string[],
): CommandTool | undefined =>
    tools
        .flatMap((tool) =>
            tool.commands
                .filter((command) => wordsMatch(command, words))
                .map((command) => ({ tool, length: command.length })),
        )
        .sort((a, b) => b.length - a.length)[0]?.tool;

/** Whether a command that should only look does just that. */
const onlyLooks = (binary: string, args: string[]): boolean => {
    if (args.some((arg) => ACTING[binary]?.test(arg))) return false;
    if (binary === "git" && ["clone", "fetch", "ls-remote"].includes(args[0]!))
        return args
            .slice(1)
            .every((arg) =>
                arg.startsWith("-")
                    ? DOWNLOAD_OPTION.test(arg)
                    : !ELSEWHERE.test(arg),
            );
    // A file may name any resource, secrets included.
    if (binary === "kubectl" && ["get", "describe"].includes(args[0]!))
        return !args.some((arg) => /^(-[fk]|--filename|--kustomize)/.test(arg));
    return true;
};

/** The tool a command needs. Anything unknown is "Everything else". */
export const commandTool = (
    tools: CommandTool[],
    binary: string,
    args: string[],
): CommandTool => {
    const words = [binary, ...args];
    const named = (name: string) => tools.find((t) => t.name === name);
    const others = named("change")!;
    const found = toolOf(tools, words);
    if (!found) return others;
    if (found.access === "write") return found;
    // A secret is an account's, not something to look at in passing.
    if (binary === "kubectl" && args.some((arg) => SECRET.test(arg)))
        return onlyLooks(binary, args) ? (named("secrets") ?? others) : others;
    if (onlyLooks(binary, args)) return found;
    return (
        toolOf(
            tools.filter((t) => t.access === "write"),
            words,
        ) ?? others
    );
};

/** The tools some command of `binary` may need. */
export const toolsOf = (tools: CommandTool[], binary: string): CommandTool[] =>
    tools.filter(
        (t) =>
            t.commands.length === 0 ||
            t.commands.some((c) => c.startsWith(`${binary} `)),
    );
