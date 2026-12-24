import { spawn } from "node:child_process";

const MAX_OUTPUT = 40_000;
/** What a program that printed nothing gives. */
export const NO_OUTPUT = "(no output)";
const TIMEOUT_MS = 120_000;

export interface RunOptions {
    cwd: string;
    signal: AbortSignal;
    /** The whole environment: nothing is added to it. */
    env: NodeJS.ProcessEnv;
    /** A macOS sandbox profile to run in. */
    sandboxFile?: string | null;
    input?: string;
    /** Leaves out the warnings of a command that worked. */
    onlyOutput?: boolean;
    /** What is kept of the output, in characters. */
    maxOutput?: number;
}

/** Runs a program, without a shell, and returns what it printed. */
export const runCommand = (
    command: string,
    args: string[],
    options: RunOptions,
): Promise<string> =>
    new Promise((resolve, reject) => {
        const [program, programArgs] = options.sandboxFile
            ? [
                  "/usr/bin/sandbox-exec",
                  ["-f", options.sandboxFile, command, ...args],
              ]
            : [command, args];
        const child = spawn(program, programArgs, {
            cwd: options.cwd,
            env: options.env,
            stdio: ["pipe", "pipe", "pipe"],
            signal: AbortSignal.any([
                options.signal,
                AbortSignal.timeout(TIMEOUT_MS),
            ]),
        });
        // It may end without reading it all.
        child.stdin.on("error", () => undefined);
        child.stdin.end(options.input);
        const max = options.maxOutput ?? MAX_OUTPUT;
        let output = "";
        let cut = false;
        const collect = (chunk: Buffer) => {
            if (output.length < max) output += chunk.toString();
            else cut = true;
        };
        child.stdout.on("data", collect);
        let warnings = "";
        child.stderr.on("data", (chunk: Buffer) => {
            if (!options.onlyOutput) collect(chunk);
            else if (warnings.length < max) warnings += chunk.toString();
        });
        child.on("error", (error) =>
            reject(
                new Error(
                    options.signal.aborted
                        ? "Stopped"
                        : error.name === "AbortError"
                          ? "Timed out after 2 minutes"
                          : error.message,
                ),
            ),
        );
        child.on("close", (code) => {
            const text =
                output.length > max || cut
                    ? `${output.slice(0, max)}\n[output cut]`
                    : output;
            if (code === 0) resolve(text || NO_OUTPUT);
            else
                reject(
                    new Error(
                        `${text}${warnings}\nExited with code ${code}`.trim(),
                    ),
                );
        });
    });
