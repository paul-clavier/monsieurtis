import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import {
    readLocalTools,
    removeLocalTool,
    toArguments,
    toVariables,
    writeLocalTool,
} from "./local-tools";
import type { LocalTool } from "./types";

const tool: LocalTool = {
    name: "weather",
    description: "The weather",
    params: [
        { name: "city", description: "", required: true },
        { name: "day-of", description: "", required: false },
    ],
    script: "echo hi",
    enabled: true,
    author: "user",
    sessionId: "s1",
};

it("writes a tool and reads it back", () => {
    const root = mkdtempSync(join(tmpdir(), "kuma-"));
    writeLocalTool(root, tool);
    expect(readLocalTools(root)).toEqual([
        { ...tool, script: "#!/bin/sh\necho hi" },
    ]);
    expect(() => writeLocalTool(root, { ...tool, name: "../x" })).toThrow();
    removeLocalTool(root, "weather");
    expect(readLocalTools(root)).toEqual([]);
});

it("passes parameters as arguments and as variables", () => {
    const values = { city: "Paris; rm -rf /", other: "x" };
    expect(toArguments(tool, values)).toEqual(["--city", "Paris; rm -rf /"]);
    expect(toVariables(tool, values)).toEqual({
        city: "Paris; rm -rf /",
        day_of: "",
    });
    expect(() => toArguments(tool, {})).toThrow("Missing --city");
});
