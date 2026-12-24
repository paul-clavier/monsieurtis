/**
 * Keeps a GitHub account to the repositories a profile lists. The account's
 * login reaches them all: so a command whose repository can't be told from
 * its arguments and the folder's settings doesn't run. Pure, and tested.
 */
import { repositoryAccess, repositoryName } from "#shared/access";
import type { RepositoryAccess, ToolAccess } from "#shared/types";

export type Repositories = Record<string, RepositoryAccess>;

/** A line of `git config --list`, without the command line's own. */
export type GitSetting = [key: string, value: string];

/** Settings of a repository that would send the login, or run a program. */
const UNSAFE_SETTING =
    /^(url\..*|http\.(?!postbuffer$|version$).*|remote\..*\.(proxy|uploadpack|receivepack|vcs)|remotes\..*|core\.(gitproxy|alternaterefscommand)|gc\.recentobjectshook)$/i;

export const unsafeSetting = (settings: GitSetting[]): string | null =>
    settings.find(([key]) => UNSAFE_SETTING.test(key))?.[0] ?? null;

const listed = (repositories: Repositories): string =>
    Object.keys(repositories).join(", ") || "none";

const check = (
    repositories: Repositories,
    name: string | null,
    access: ToolAccess,
    given = name,
): string => {
    const allowed = name && repositoryAccess(repositories, name);
    if (!allowed)
        throw new Error(
            `This profile doesn't reach ${given ?? "this repository"}. It reaches: ${listed(repositories)}.`,
        );
    if (access === "write" && allowed === "read")
        throw new Error(`This profile only reads ${name}.`);
    return name;
};

// ---- git -------------------------------------------------------------------

const GIT_OPTIONS: Record<string, RegExp> = {
    push: /^(-u|--set-upstream|-f|--force|--force-with-lease(=.+)?|--tags|--follow-tags|--all|-d|--delete|-n|--dry-run|--no-verify|-q|--quiet|-v|--verbose)$/,
    fetch: /^(-p|--prune|-t|--tags|--no-tags|--depth(=\d+)?|--unshallow|-q|--quiet|-v|--verbose)$/,
    pull: /^(-p|--prune|-t|--tags|--no-tags|--depth(=\d+)?|--unshallow|-r|--rebase|--no-rebase|--ff|--no-ff|--ff-only|--no-edit|--autostash|-q|--quiet|-v|--verbose)$/,
    clone: /^(-b|--branch(=.+)?|--depth(=\d+)?|--single-branch|--no-tags|--filter=[\w:=]+|-n|--no-checkout|--bare|-q|--quiet|-v|--verbose)$/,
    "ls-remote": /^(-h|--heads|-t|--tags|--refs|--symref|-q|--quiet)$/,
};

const TAKES_VALUE = ["--depth", "-b", "--branch"];

const isAddress = (text: string) => /[/:\\]/.test(text) || text === ".";

/** The addresses a git command goes to. */
const gitAddresses = (args: string[], settings: GitSetting[]): string[] => {
    const [command = "", ...rest] = args;
    const positional: string[] = [];
    for (let i = 0; i < rest.length; i++) {
        const arg = rest[i]!;
        if (!arg.startsWith("-")) positional.push(arg);
        else if (!GIT_OPTIONS[command]!.test(arg))
            throw new Error(
                `git ${command} ${arg} isn't available in this profile, which is limited to some repositories.`,
            );
        else if (TAKES_VALUE.includes(arg)) i++;
    }
    const [target] = positional;
    if (target !== undefined && isAddress(target)) return [target];
    if (command === "clone") return [target ?? ""];
    const remotes = settings.filter(([key]) =>
        /^remote\..+\.(url|pushurl)$/i.test(key),
    );
    if (target !== undefined)
        return remotes
            .filter(([key]) =>
                ["url", "pushurl"].some(
                    (part) => key === `remote.${target}.${part}`,
                ),
            )
            .map(([, value]) => value);
    // Which remote git picks depends on the branch: all of them must be fine.
    const picked = settings.filter(
        ([key, value]) =>
            /^(branch\..+\.(remote|pushremote)|remote\.pushdefault)$/i.test(
                key,
            ) && isAddress(value),
    );
    return [...remotes, ...picked].map(([, value]) => value);
};

export const checkGit = (
    repositories: Repositories,
    args: string[],
    settings: GitSetting[],
) => {
    const command = args[0] ?? "";
    // The others stay on this computer: they are never signed in.
    if (!(command in GIT_OPTIONS)) return;
    const addresses = gitAddresses(args, settings);
    if (addresses.length === 0)
        throw new Error("Name the repository: this folder has no such remote.");
    for (const address of addresses)
        check(
            repositories,
            // A bare "owner/name" is a folder for git.
            /^(https:\/\/|git@|ssh:\/\/)/i.test(address)
                ? repositoryName(address)
                : null,
            command === "push" ? "write" : "read",
            address,
        );
};

// ---- gh --------------------------------------------------------------------

/** They work on one repository, which `--repo` or GH_REPO says. */
const GH_COMMANDS = [
    "issue",
    "pr",
    "run",
    "workflow",
    "release",
    "label",
    "cache",
];

/** Those of them that also reach another one. */
const GH_REFUSED = ["issue transfer", "issue develop", "label clone"];

const REPO_FILES = ["read-file", "read-dir"];

/** Words that widen a search. */
const WIDENING = /\b(repo|org|user|owner|enterprise)\s*:|\bOR\b|[()]/i;

const folderRepository = (settings: GitSetting[]): string | null => {
    const url = settings.find(([key]) => key === "remote.origin.url")?.[1];
    return url ? repositoryName(url) : null;
};

/** What `--repo` says, each time it is given. */
const namedRepositories = (args: string[]): string[] =>
    args.flatMap((arg, i) => {
        if (arg === "-R" || arg === "--repo") return [args[i + 1] ?? ""];
        if (arg.startsWith("--repo=")) return [arg.slice("--repo=".length)];
        if (arg.startsWith("-R")) return [arg.slice(2).replace(/^=/, "")];
        // Grouped with others, whether it is the option can't be told.
        if (/^-[a-zA-Z]+R/.test(arg))
            throw new Error(`Write the options of ${arg} one by one.`);
        return [];
    });

/** Checks a gh command, and returns the repository it is about. */
export const checkGh = (
    repositories: Repositories,
    args: string[],
    access: ToolAccess,
    settings: GitSetting[],
): string => {
    const [command = "", action = ""] = args;
    const refuse = (why: string): never => {
        throw new Error(
            `gh ${command} ${action} ${why}: this profile is limited to ${listed(repositories)}.`,
        );
    };
    const allow = (name: string | null, given?: string) =>
        check(repositories, name, access, given);

    // An address says another repository than --repo does.
    for (const arg of args) {
        const value = arg.replace(/^--?[\w-]+=/, "");
        const address = /^\w+:\/\//.test(value)
            ? /^https:\/\/github\.com\/([\w-]+\/[\w.-]+)(?:[/?#]|$)/i.exec(
                  value,
              )
            : /^(?:github\.com\/)?([\w-]+\/[\w.-]+)#\d+$/i.exec(value);
        if (address) allow(repositoryName(address[1]!), address[1]);
        else if (/^\w+:\/\//.test(value)) allow(null, value);
    }

    const named = namedRepositories(args).map((given) =>
        allow(repositoryName(given), given),
    );
    const target = () =>
        named[0] ??
        allow(
            folderRepository(settings) ??
                refuse("needs --repo owner/name in this folder"),
        );

    if (command === "api") {
        const path =
            /^\/?repos\/((?:\{owner\}\/\{repo\})|[\w-]+\/[\w.-]+)(?:[/?]|$)/.exec(
                action,
            )?.[1];
        if (!path || /\.\.|%|\\/.test(action))
            return refuse("isn't about one repository");
        return path === "{owner}/{repo}"
            ? target()
            : allow(repositoryName(path), path);
    }
    if (action.startsWith("-") || action === "")
        return refuse("needs its action first");
    if (command === "repo") {
        if (REPO_FILES.includes(action)) return target();
        if (!["view", "edit"].includes(action))
            return refuse("isn't available");
        const given = args[2] ?? "";
        const name = given.startsWith("-") ? null : repositoryName(given);
        return name ? allow(name) : refuse("needs owner/name right after");
    }
    if (command === "search") {
        if (named.length === 0) refuse("needs --repo owner/name");
        if (args.some((arg) => WIDENING.test(arg) || /^--owner/.test(arg)))
            refuse("can't look further than --repo");
        return named[0]!;
    }
    if (
        !GH_COMMANDS.includes(command) ||
        GH_REFUSED.includes(`${command} ${action}`)
    )
        return refuse("isn't available");
    // What formats the answer isn't part of the search.
    const formats = ["--jq", "-q", "--template", "-t"];
    if (
        ["list", "ls"].includes(action) &&
        args.some((a, i) => WIDENING.test(a) && !formats.includes(args[i - 1]!))
    )
        refuse("can't look further than its repository");
    return target();
};
