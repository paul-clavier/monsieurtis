#!/usr/bin/env bun
import { paint } from "../utils/log";
import { COMMANDS } from "./commands";
import { CtlError } from "./google";

const usage = () =>
    [
        "Usage: tisctl <command>",
        "",
        ...COMMANDS.map(
            ({ name, description }) =>
                `  ${name.padEnd(8)}  ${paint("dim", description)}`,
        ),
    ].join("\n");

const main = async ([name, ...args]: string[]): Promise<number> => {
    if (!name || ["-h", "--help", "help"].includes(name)) {
        console.log(usage());
        return 0;
    }
    const command = COMMANDS.find((c) => c.name === name);
    if (!command) throw new CtlError(`unknown command "${name}"\n\n${usage()}`);
    return command.run(args);
};

try {
    process.exit(await main(process.argv.slice(2)));
} catch (error) {
    const { message, stack, name } = error as Error;
    // Google's answers, wrong arguments and no network speak for themselves.
    const known =
        error instanceof CtlError ||
        name === "TimeoutError" ||
        String((error as { code?: unknown }).code).match(
            /PARSE_ARGS|Connection/,
        );
    console.error(`${paint("red", "tisctl")} ${known ? message : stack}`);
    process.exit(1);
}
