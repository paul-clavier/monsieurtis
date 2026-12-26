/**
 * The user's scripts, on disk: `~/.kuma/tools/<name>/tool.json` and the
 * script `run` beside it. Shared by the app and the `kuma` CLI.
 */
import {
    existsSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from "node:fs";
import { join } from "node:path";
import type { LocalTool } from "./types";

const TOOL_NAME = /^[a-z][a-z0-9-]{0,39}$/;
const PARAM_NAME = /^[a-z][a-z0-9_-]{0,39}$/;

export const readLocalTool = (root: string, name: string): LocalTool | null => {
    if (!TOOL_NAME.test(name)) return null;
    const folder = join(root, name);
    try {
        const manifest = JSON.parse(
            readFileSync(join(folder, "tool.json"), "utf8"),
        ) as Omit<LocalTool, "name" | "script">;
        return {
            name,
            description: manifest.description,
            params: manifest.params,
            enabled: manifest.enabled,
            author: manifest.author,
            ...(manifest.sessionId ? { sessionId: manifest.sessionId } : {}),
            script: readFileSync(join(folder, "run"), "utf8"),
        };
    } catch {
        return null;
    }
};

export const readLocalTools = (root: string): LocalTool[] =>
    existsSync(root)
        ? readdirSync(root)
              .sort()
              .map((name) => readLocalTool(root, name))
              .filter((tool): tool is LocalTool => tool !== null)
        : [];

/** Throws if it can't be a tool. */
export const checkLocalTool = (tool: LocalTool) => {
    if (!TOOL_NAME.test(tool.name))
        throw new Error("Use lowercase letters, digits and dashes");
    for (const param of tool.params)
        if (!PARAM_NAME.test(param.name))
            throw new Error(`Invalid parameter name: ${param.name}`);
};

export const writeLocalTool = (root: string, tool: LocalTool) => {
    checkLocalTool(tool);
    const { name, script, ...manifest } = tool;
    const folder = join(root, name);
    mkdirSync(folder, { recursive: true });
    writeFileSync(
        join(folder, "run"),
        script.startsWith("#!") ? script : `#!/bin/sh\n${script}`,
        { mode: 0o755 },
    );
    writeFileSync(
        join(folder, "tool.json"),
        `${JSON.stringify(manifest, null, 2)}\n`,
    );
};

export const removeLocalTool = (root: string, name: string) => {
    if (TOOL_NAME.test(name))
        rmSync(join(root, name), { recursive: true, force: true });
};

/** `{ city: "Paris" }` as `--city Paris`, in the order of the parameters. */
export const toArguments = (
    tool: LocalTool,
    values: Record<string, unknown>,
): string[] =>
    tool.params.flatMap((param) => {
        const value = values[param.name];
        if (value === undefined || value === null || value === "") {
            if (param.required) throw new Error(`Missing --${param.name}`);
            return [];
        }
        return [`--${param.name}`, String(value as string)];
    });

/** The same as variables, so that a shell script can write `$city`. */
export const toVariables = (
    tool: LocalTool,
    values: Record<string, unknown>,
): Record<string, string> =>
    Object.fromEntries(
        tool.params.map(({ name }) => [
            name.replaceAll("-", "_"),
            String((values[name] ?? "") as string),
        ]),
    );
