/** Kuma's server on the user's own Modal account, put there with Modal's CLI. */
import type { KeyPair } from "#shared/types";
import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { passingFolder } from "./paths";
import { ensureProgram } from "./programs";

type ModalToken = KeyPair;

const VERSION = "1.7.1";
const SECRET = "kuma-server";
const VOLUMES = ["kuma-data", "kuma-work"];
const BUILD_MS = 15 * 60_000;

export interface ServerAccess {
    url: string;
    /** Opens the server. Modal is only given its hash. */
    key: string;
    /** Encrypts what the server keeps. */
    dataKey: string;
}

type Run = (args: string[]) => Promise<string>;

/** Modal's CLI, signed in with the user's token, or as it is on this computer. */
const modalIn =
    (folder: string, token: ModalToken | null): Run =>
    async (args) => {
        const uv = await ensureProgram("uv");
        const env = { ...process.env };
        const passing = token && passingFolder();
        if (token) {
            // Not in its environment, that any program of the user can read.
            env.MODAL_CONFIG_PATH = join(passing!, "modal.toml");
            writeFileSync(
                env.MODAL_CONFIG_PATH,
                `[kuma]\ntoken_id = ${JSON.stringify(token.id)}\ntoken_secret = ${JSON.stringify(token.secret)}\nactive = true\n`,
                { mode: 0o600 },
            );
            // They would come before the file.
            for (const name of ["TOKEN_ID", "TOKEN_SECRET", "PROFILE"])
                delete env[`MODAL_${name}`];
        }
        return new Promise<string>((resolve, reject) => {
            const child = spawn(
                uv,
                [
                    "tool",
                    "run",
                    "--from",
                    `modal==${VERSION}`,
                    "modal",
                    ...args,
                ],
                {
                    cwd: folder,
                    env,
                    stdio: ["ignore", "pipe", "pipe"],
                    timeout: BUILD_MS,
                },
            );
            let output = "";
            const keep = (chunk: Buffer) => (output += chunk.toString());
            child.stdout.on("data", keep);
            child.stderr.on("data", keep);
            child.on("error", reject);
            child.on("close", (code) => {
                if (code === 0) return resolve(output);
                reject(new Error(modalError(output, token !== null)));
            });
        }).finally(() => {
            if (passing) rmSync(passing, { recursive: true, force: true });
        });
    };

/** What went wrong, in words the user can act on. */
export const modalError = (output: string, hasToken: boolean): string => {
    if (
        !/token (missing|not found)|could not authenticate|token.*(invalid|not valid|validation)/i.test(
            output,
        )
    )
        return output.trim().split("\n").at(-1) || "Modal failed";
    return hasToken
        ? "Modal refused your token: replace it in Keys"
        : "Add your Modal token in Keys first";
};

export const deployServer = async (
    folder: string,
    earlier: ServerAccess | null,
    token: ModalToken | null,
): Promise<ServerAccess> => {
    const modal = modalIn(folder, token);
    const key = earlier?.key ?? randomBytes(32).toString("base64url");
    const dataKey = earlier?.dataKey ?? randomBytes(32).toString("base64");
    const passing = passingFolder();
    try {
        // In a file: other programs can read a command's arguments.
        const file = join(passing, "secret.json");
        writeFileSync(
            file,
            JSON.stringify({
                KUMA_ACCESS_HASH: createHash("sha256")
                    .update(key)
                    .digest("hex"),
                KUMA_DATA_KEY: dataKey,
            }),
            { mode: 0o600 },
        );
        await modal([
            "secret",
            "create",
            SECRET,
            "--from-json",
            file,
            "--force",
        ]);
    } finally {
        rmSync(passing, { recursive: true, force: true });
    }
    await modal([
        "image",
        "build",
        "--name",
        "kuma-sandbox",
        "--file",
        "sandbox.Dockerfile",
        ".",
    ]);
    const output = await modal(["deploy", "server.py"]);
    const url = /https:\/\/[\w.-]+\.modal\.run/.exec(
        output.replace(/\s*\n\s*/g, ""),
    )?.[0];
    if (!url) throw new Error("Modal gave no address");
    return { url, key, dataKey };
};

/** Set-up may have stopped halfway: what isn't there is as good as deleted. */
export const deleteServer = async (
    folder: string,
    token: ModalToken | null,
) => {
    const modal = modalIn(folder, token);
    await modal(["app", "stop", "kuma", "--yes"]).catch((error: Error) => {
        if (!/no app|not found|could not find/i.test(error.message))
            throw error;
    });
    const remove = (kind: string, name: string) =>
        modal([kind, "delete", name, "--yes", "--allow-missing"]);
    for (const name of VOLUMES) await remove("volume", name);
    // Of a server from before its clock was in the gateway.
    await remove("dict", "kuma-awake");
    await remove("secret", SECRET);
};
