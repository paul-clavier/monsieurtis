import { lstatSync, mkdirSync, readlinkSync } from "node:fs";
import { homedir } from "node:os";
import { basename, delimiter, dirname, join, resolve } from "node:path";
import { isInside, realPath } from "./grants";
import { paths } from "./paths";

/**
 * Where the programs of this computer keep the user's own logins. No session
 * gets to them: what an agent may reach is set up in Kuma, access by access.
 */
const LOGINS = [
    ".ssh",
    ".git-credentials",
    ".netrc",
    ".kube",
    ".docker",
    ".aws",
    ".azure",
    ".config/gh",
    ".config/gcloud",
    ".config/op",
    ".config/scw",
    ".config/doctl",
    ".config/hcloud",
    ".terraform.d",
    "Library/Keychains",
    // 1Password's SSH agent.
    "Library/Group Containers/2BUA8C4S2C.com.1password",
];

/**
 * What this computer runs by itself, outside of any sandbox. A command that
 * could write there would have its own run with all of the user's rights.
 */
const STARTUP = [
    ".zshrc",
    ".zshenv",
    ".zprofile",
    ".zlogin",
    ".zlogout",
    ".oh-my-zsh",
    ".bashrc",
    ".bash_profile",
    ".bash_login",
    ".bash_logout",
    ".profile",
    ".inputrc",
    ".gitconfig",
    ".config/git",
    ".config/fish",
    ".config/zsh",
    ".config/mise",
    ".config/direnv",
    ".npmrc",
    ".tmux.conf",
    ".vimrc",
    ".config/nvim",
    ".claude",
    ".local/bin",
    ".bun/bin",
    ".cargo/bin",
    ".deno/bin",
    "bin",
    // Where version managers keep the programs that the PATH leads to.
    ".local/share/mise",
    ".local/share/uv",
    ".local/share/pnpm",
    ".asdf",
    ".nvm",
    ".pyenv",
    ".rbenv",
    ".sdkman",
    ".volta",
    "Library/pnpm",
    ".iterm2",
    "Applications",
    "Library/LaunchAgents",
    "Library/Application Scripts",
    "Library/Services",
];

/** The user's folders that hold programs: the shell looks for them there. */
const programFolders = (): string[] =>
    (process.env.PATH ?? "")
        .split(delimiter)
        .filter(
            (path) =>
                path.startsWith("/") &&
                isInside(homedir(), path) &&
                resolve(path) !== homedir(),
        );

const linkAt = (path: string): string | null => {
    try {
        return lstatSync(path).isSymbolicLink() ? readlinkSync(path) : null;
    } catch {
        return null;
    }
};

/**
 * A path, each link it leads through, and where it ends: whoever can replace
 * one of them decides what is found there.
 */
export const wayThrough = (path: string): string[] => {
    const way = new Set([path]);
    // Links may go round in circles.
    for (let at = path, i = 0; i < 32; i++) {
        at = join(realPath(dirname(at)), basename(at));
        way.add(at);
        const target = linkAt(at);
        if (target === null) break;
        at = resolve(dirname(at), target);
    }
    return [...way];
};

const allWays = (found: string[]): string[] => [
    ...new Set(found.flatMap(wayThrough)),
];

export const startupPaths = (): string[] =>
    allWays([
        "/Applications",
        "/opt/homebrew",
        "/usr/local",
        ...STARTUP.map((path) => join(homedir(), path)),
        ...programFolders(),
    ]);

export const protectedPaths = (): string[] =>
    allWays([
        paths.root,
        join(homedir(), "Library", "Application Support", "Kuma"),
        "/var/run/docker.sock",
        ...LOGINS.map((path) => join(homedir(), path)),
    ]);

/**
 * The folders that most of these paths are in. If one wasn't there, a command
 * could put it there whole, with what it wants in it.
 */
export const keepParents = () => {
    for (const path of [".config", ".local/share"])
        mkdirSync(join(homedir(), path), { recursive: true });
};
