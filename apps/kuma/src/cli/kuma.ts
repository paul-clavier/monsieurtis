/** `kuma`: lists and runs the user's own tools, from any terminal. */
import {
    readLocalTool,
    readLocalTools,
    removeLocalTool,
    toArguments,
    toVariables,
    writeLocalTool,
} from "#shared/local-tools";
import { spawnSync } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";

const root = join(process.env.KUMA_HOME ?? join(homedir(), ".kuma"), "tools");

const USAGE = `Usage:
  kuma list                          Your tools
  kuma run <tool> [--param value]    Run a tool
  kuma show <tool>                   A tool's parameters and script
  kuma add <tool> <description>      Create a tool from the script on stdin
        [--param name[:description]] Repeat for each parameter
  kuma remove <tool>                 Delete a tool`;

const readStdin = async (): Promise<string> => {
    let text = "";
    for await (const chunk of process.stdin) text += String(chunk);
    return text;
};

const main = async ([command, name, ...rest]: string[]): Promise<number> => {
    if (command === "list") {
        for (const tool of readLocalTools(root))
            console.log(
                `${tool.name.padEnd(24)} ${tool.enabled ? "" : "(to review) "}${tool.description}`,
            );
        return 0;
    }
    if (!command || !name) {
        console.log(USAGE);
        return command && command !== "help" ? 1 : 0;
    }
    if (command === "add") {
        const { values, positionals } = parseArgs({
            args: rest,
            allowPositionals: true,
            options: { param: { type: "string", multiple: true } },
        });
        writeLocalTool(root, {
            name,
            description: positionals.join(" "),
            params: (values.param ?? []).map((param) => {
                const [key = "", ...description] = param.split(":");
                return {
                    name: key,
                    description: description.join(":"),
                    required: true,
                };
            }),
            script: await readStdin(),
            enabled: true,
            author: "user",
        });
        return 0;
    }
    const tool = readLocalTool(root, name);
    if (!tool) throw new Error(`No tool named ${name}`);
    if (command === "show") {
        console.log(tool.description);
        for (const param of tool.params)
            console.log(`  --${param.name}  ${param.description}`);
        console.log(`\n${tool.script}`);
        return 0;
    }
    if (command === "remove") {
        removeLocalTool(root, name);
        return 0;
    }
    if (command === "run") {
        const { values } = parseArgs({
            args: rest,
            options: Object.fromEntries(
                tool.params.map((p) => [p.name, { type: "string" as const }]),
            ),
        });
        const env: NodeJS.ProcessEnv = {
            ...process.env,
            ...toVariables(tool, values),
        };
        // Set by the `kuma` launcher, for itself only.
        delete env.ELECTRON_RUN_AS_NODE;
        const { status, error } = spawnSync(
            join(root, name, "run"),
            toArguments(tool, values),
            { stdio: "inherit", env },
        );
        if (error) throw error;
        return status ?? 1;
    }
    console.log(USAGE);
    return 1;
};

main(process.argv.slice(2)).then(
    (code) => {
        process.exitCode = code;
    },
    (error: Error) => {
        console.error(error.message);
        process.exitCode = 1;
    },
);
