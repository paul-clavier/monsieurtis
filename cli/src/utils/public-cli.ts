import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { error, info } from "./log";
import { repoPath } from "./paths";
import { run } from "./process";

/** The public `tis` (apps/tis/cli): the one built here, else the installed one. */
const PLACES = [
    repoPath("apps/tis/cli/generated/cli/target/release/tis"),
    join(process.env.TIS_INSTALL_DIR ?? join(homedir(), ".local/bin"), "tis"),
];

/**
 * In this repo, `tis` is the developers' CLI. What it doesn't know goes to the
 * public one, so that `tis login` and `tis linlin setups list` work here too.
 */
export const runPublicCli = async (args: string[]): Promise<number> => {
    const binary = PLACES.find((path) => existsSync(path));
    if (!binary) {
        error(`"tis ${args.join(" ")}" needs the public CLI. To install it:`);
        info("curl -fsSL https://monsieurtis.com/install.sh | sh");
        return 1;
    }
    return run([binary, ...args], { cwd: process.cwd() });
};
