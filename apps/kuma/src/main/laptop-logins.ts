import { homedir } from "node:os";
import { join } from "node:path";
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
    "bin",
    "Applications",
    "Library/LaunchAgents",
    "Library/Application Scripts",
    "Library/Services",
];

export const startupPaths = (): string[] => [
    "/Applications",
    "/opt/homebrew",
    "/usr/local",
    ...STARTUP.map((path) => join(homedir(), path)),
];

export const protectedPaths = (): string[] => [
    paths.root,
    join(homedir(), "Library", "Application Support", "Kuma"),
    "/var/run/docker.sock",
    ...LOGINS.map((path) => join(homedir(), path)),
];
