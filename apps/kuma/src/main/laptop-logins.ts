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

export const protectedPaths = (): string[] => [
    paths.root,
    join(homedir(), "Library", "Application Support", "Kuma"),
    "/var/run/docker.sock",
    ...LOGINS.map((path) => join(homedir(), path)),
];
