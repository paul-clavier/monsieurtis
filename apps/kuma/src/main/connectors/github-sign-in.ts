import type { ChildProcess } from "node:child_process";
import { spawn } from "node:child_process";
import { rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { passingFolder } from "../paths";
import { ensureProgram } from "../programs";
import { runCommand } from "./run-command";

export interface GithubAccount {
    login: string;
    userId: number;
    token: string;
}

export const DEVICE_URL = "https://github.com/login/device";

/** The token `gh auth token` printed, which may come after a warning. */
export const readToken = (output: string): string => {
    const token = output.trim().split("\n").at(-1)?.trim() ?? "";
    if (!/^\w+$/.test(token)) throw new Error("GitHub sent no token");
    return token;
};

/**
 * Signs gh in for the time a folder is there. Any program of the user can read
 * the environment of another, so the token isn't in it.
 */
export const ghLogin = (folder: string, token: string): NodeJS.ProcessEnv => {
    const write = (name: string, lines: string[]) =>
        writeFileSync(join(folder, name), `${lines.join("\n")}\n`, {
            mode: 0o600,
        });
    // Without its version, gh would first change the other file.
    write("config.yml", ['version: "1"', "git_protocol: https"]);
    write("hosts.yml", [
        "github.com:",
        `    oauth_token: ${JSON.stringify(token)}`,
        "    git_protocol: https",
    ]);
    return { GH_CONFIG_DIR: folder };
};

/** Who a token belongs to. */
export const githubUser = async (
    token: string,
): Promise<{ login: string; userId: number }> => {
    const gh = await ensureProgram("gh");
    const folder = passingFolder();
    try {
        const out = await runCommand(gh, ["api", "user"], {
            cwd: folder,
            signal: AbortSignal.timeout(20_000),
            env: { HOME: folder, ...ghLogin(folder, token) },
        });
        const user = JSON.parse(out) as { login: string; id: number };
        return { login: user.login, userId: user.id };
    } finally {
        rmSync(folder, { recursive: true, force: true });
    }
};

/**
 * GitHub's sign-in with a one-time code, done by its own CLI in a folder that
 * is thrown away after. The user picks the account on GitHub's page.
 */
export class GithubSignIn {
    private child: ChildProcess | null = null;
    private folder: string | null = null;
    private done: Promise<void> | null = null;
    private env: NodeJS.ProcessEnv = {};
    /** Counts the sign-ins started or given up: only the last one goes on. */
    private turn = 0;

    async start(): Promise<string> {
        this.cancel();
        const { turn } = this;
        const gh = await ensureProgram("gh");
        if (turn !== this.turn) throw new Error("Sign-in cancelled");
        const folder = passingFolder();
        this.folder = folder;
        this.env = {
            HOME: folder,
            GH_CONFIG_DIR: folder,
            PATH: "/usr/bin:/bin",
            NO_COLOR: "1",
        };
        const child = spawn(
            gh,
            [
                "auth",
                "login",
                ...["--hostname", "github.com"],
                ...["--git-protocol", "https"],
                "--web",
                "--skip-ssh-key",
                // Otherwise it would replace the user's own login in the keychain.
                "--insecure-storage",
                // An expiring token is renewed by gh, where it keeps it: not here.
                "--no-expiring",
            ],
            { env: this.env, cwd: folder, stdio: ["ignore", "pipe", "pipe"] },
        );
        this.child = child;
        let output = "";
        this.done = new Promise((resolve, reject) => {
            child.on("error", reject);
            child.on("close", (code) =>
                code === 0
                    ? resolve()
                    : reject(new Error("The sign-in wasn't completed")),
            );
        });
        this.done.catch(() => undefined);
        return new Promise((resolve, reject) => {
            const read = (chunk: Buffer) => {
                output += chunk.toString();
                const code = /\b[A-Z0-9]{4}-[A-Z0-9]{4}\b/.exec(output)?.[0];
                if (code) resolve(code);
            };
            child.stdout.on("data", read);
            child.stderr.on("data", read);
            this.done!.then(
                () => reject(new Error("GitHub sent no code")),
                () => reject(new Error("GitHub didn't answer")),
            );
        });
    }

    /** Waits for the user to finish on GitHub's page. */
    async finish(): Promise<GithubAccount> {
        const { folder, done, env } = this;
        if (!folder || !done) throw new Error("No sign-in is running");
        try {
            await done;
            const gh = await ensureProgram("gh");
            const token = readToken(
                await runCommand(gh, ["auth", "token"], {
                    cwd: folder,
                    signal: AbortSignal.timeout(10_000),
                    env,
                }),
            );
            return { token, ...(await githubUser(token)) };
        } finally {
            rmSync(folder, { recursive: true, force: true });
        }
    }

    cancel() {
        this.turn++;
        this.child?.kill();
        if (this.folder) rmSync(this.folder, { recursive: true, force: true });
        this.child = null;
        this.folder = null;
        this.done = null;
    }
}
