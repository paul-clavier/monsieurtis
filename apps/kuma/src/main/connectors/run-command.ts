import { spawn } from "node:child_process";

const MAX_OUTPUT = 40_000;
const TIMEOUT_MS = 120_000;

/** Runs a program, without a shell, and returns what it printed. */
export const runCommand = (
    command: string,
    args: string[],
    options: { cwd: string; signal: AbortSignal; env?: Record<string, string> },
): Promise<string> =>
    new Promise((resolve, reject) => {
        const child = spawn(command, args, {
            cwd: options.cwd,
            env: { ...process.env, ...options.env },
            stdio: ["ignore", "pipe", "pipe"],
            signal: AbortSignal.any([
                options.signal,
                AbortSignal.timeout(TIMEOUT_MS),
            ]),
        });
        let output = "";
        let cut = false;
        const collect = (chunk: Buffer) => {
            if (output.length < MAX_OUTPUT) output += chunk.toString();
            else cut = true;
        };
        child.stdout.on("data", collect);
        child.stderr.on("data", collect);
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
                output.length > MAX_OUTPUT || cut
                    ? `${output.slice(0, MAX_OUTPUT)}\n[output cut]`
                    : output;
            if (code === 0) resolve(text || "(no output)");
            else reject(new Error(`${text}\nExited with code ${code}`.trim()));
        });
    });
