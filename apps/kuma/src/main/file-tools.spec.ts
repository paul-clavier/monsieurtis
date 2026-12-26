import { spawn } from "node:child_process";
import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    realpathSync,
    symlinkSync,
    writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { guardedFiles, readSurely } from "./file-tools";
import { decideFile, namedPath } from "./grants";
import { sandboxProfile, sandboxShell } from "./sandbox";

const setUp = () => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), "kuma-files-")));
    const folder = join(root, "work");
    mkdirSync(folder);
    mkdirSync(join(root, "logins"));
    writeFileSync(join(root, "logins/key"), "secret");
    writeFileSync(join(folder, "a.txt"), "mine");
    return { root, folder, key: join(root, "logins/key") };
};

it("decides on the file that would be opened, however it is named", () => {
    const { folder, key } = setUp();
    symlinkSync(key, join(folder, "@link"));
    symlinkSync(key, join(folder, "it\u2019s"));
    symlinkSync(key, join(folder, "a b"));
    for (const name of [
        key,
        pathToFileURL(key).href,
        pathToFileURL(key).href.replace("file:", "FILE:"),
        "../logins/key",
        "@link",
        "it's",
        "a\u00A0b",
    ])
        expect(namedPath(name, folder, true)).toBe(key);
    expect(namedPath("@a.txt", folder, true)).toBe(join(folder, "a.txt"));
    expect(namedPath("new/b.txt", folder, false)).toBe(
        join(folder, "new/b.txt"),
    );
});

it("keeps agents from what this computer runs by itself", () => {
    const decide = (path: string) =>
        decideFile({
            mode: "on",
            path,
            folder: "/Users/me",
            ownFolder: false,
            protectedPaths: ["/Users/me/.ssh"],
            startupPaths: ["/Users/me/.zshrc"],
            recursive: false,
        }).decision;
    expect(decide("/Users/me/.zshrc")).toBe("deny");
    expect(decide("/Users/me/.ZSHRC")).toBe("deny");
    expect(decide("/Users/me/.SSH/key")).toBe("deny");
    expect(decide("/Users/me/notes")).toBe("allow");
});

it("reads files only, up to a size", () => {
    const { folder } = setUp();
    expect(readSurely(join(folder, "a.txt")).toString()).toBe("mine");
    expect(() => readSurely(join(folder, "a.txt"), 3)).toThrow("too large");
    expect(() => readSurely(folder)).toThrow("isn't a file");
});

it("never reads through a link that is put there meanwhile", async () => {
    const { folder, key } = setUp();
    const file = join(folder, "f");
    const swap = spawn(process.execPath, [
        "-e",
        `const fs=require("fs");const [f,k]=process.argv.slice(1);
         for(;;){fs.writeFileSync(f+"1","mine");fs.renameSync(f+"1",f);
         fs.symlinkSync(k,f+"2");fs.renameSync(f+"2",f)}`,
        file,
        key,
    ]);
    try {
        while (!existsSync(file)) await new Promise((r) => setTimeout(r, 10));
        const read = new Set<string>();
        for (let i = 0; i < 5000; i++)
            try {
                read.add(readSurely(file).toString());
            } catch {
                // It kept changing.
            }
        expect(read).not.toContain("secret");
    } finally {
        swap.kill("SIGKILL");
    }
});

describe.runIf(process.platform === "darwin")("beside a terminal", () => {
    const { root, folder, key } = setUp();
    writeFileSync(join(root, ".zshrc"), "");
    const profile = join(root, "profile.sb");
    writeFileSync(
        profile,
        sandboxProfile({
            protectedPaths: [join(root, "logins")],
            startupPaths: [join(root, ".zshrc"), join(root, ".zshenv")],
            readablePaths: [],
            allowedPaths: [],
        }),
    );
    const files = guardedFiles(sandboxShell(profile))!;

    it("writes what the terminal could, and nothing else", async () => {
        await files.write.mkdir(join(folder, "x/y"));
        await files.write.writeFile(join(folder, "x/y/z"), "é\n$(whoami)");
        expect(readFileSync(join(folder, "x/y/z"), "utf8")).toBe(
            "é\n$(whoami)",
        );
        symlinkSync(key, join(folder, "out"));
        for (const path of [
            key,
            join(folder, "out"),
            join(root, ".zshrc"),
            join(root, ".ZSHRC"),
            join(root, ".zshenv"),
            join(root, ".ZSHENV"),
        ])
            await expect(
                files.write.writeFile(path, "x"),
                path,
            ).rejects.toThrow();
        expect(readFileSync(key, "utf8")).toBe("secret");
    });

    it("drops what a search found if something moved", async () => {
        const path = join(folder, "a.txt");
        let calls = 0;
        const tool = files.steady({
            execute: (_id: string, _args: { path: string }) => {
                if (calls++ === 0) writeFileSync(join(folder, "new"), "");
                return Promise.resolve(calls);
            },
        });
        await expect(tool.execute("1", { path })).resolves.toBe(2);
    });
});
