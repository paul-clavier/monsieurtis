import { execFile } from "node:child_process";
import {
    mkdirSync,
    mkdtempSync,
    realpathSync,
    symlinkSync,
    writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { beforeEach, expect, it } from "vitest";
import type { Git } from "./changes";
import { readDiff, readWorkspace } from "./changes";

const run = promisify(execFile);
const git: Git = async (cwd, args) =>
    (
        await run("git", args, {
            cwd,
            env: {
                PATH: process.env.PATH,
                GIT_CONFIG_GLOBAL: "/dev/null",
                GIT_AUTHOR_NAME: "a",
                GIT_AUTHOR_EMAIL: "a@a.test",
                GIT_COMMITTER_NAME: "a",
                GIT_COMMITTER_EMAIL: "a@a.test",
            },
        })
    ).stdout;

let folder: string;
beforeEach(() => {
    folder = realpathSync(mkdtempSync(join(tmpdir(), "kuma-")));
});
const write = (path: string, text: string) =>
    writeFileSync(join(folder, path), text);

it("has nothing to say of a folder without git", async () => {
    expect(await readWorkspace(git, folder)).toEqual({
        branch: null,
        files: null,
    });
});

it("counts what changed since the main branch, committed or not", async () => {
    await git(folder, ["init", "-q", "-b", "main"]);
    write("a.txt", "one\ntwo\n");
    // Before the first commit.
    expect((await readWorkspace(git, folder)).files).toEqual([
        { path: "a.txt", added: 2, removed: 0 },
    ]);
    await git(folder, ["add", "."]);
    await git(folder, ["commit", "-qm", "first"]);
    await git(folder, ["switch", "-qc", "feat/x"]);
    write("b.txt", "b\n");
    await git(folder, ["add", "."]);
    await git(folder, ["commit", "-qm", "second"]);
    write("a.txt", "one\n2\n3\n");
    mkdirSync(join(folder, "new"));
    write("new/é c.txt", "c");
    symlinkSync("/etc/hosts", join(folder, "link"));

    // From a folder inside the repository too.
    expect(await readWorkspace(git, join(folder, "new"))).toEqual({
        branch: "feat/x",
        files: [
            { path: "a.txt", added: 2, removed: 1 },
            { path: "b.txt", added: 1, removed: 0 },
            { path: "link", added: 0, removed: 0 },
            { path: "new/é c.txt", added: 1, removed: 0 },
        ],
    });
    expect(await readDiff(git, folder, "a.txt")).toBe(
        "@@ -1,2 +1,3 @@\n one\n-two\n+2\n+3\n",
    );
    expect(await readDiff(git, folder, "new/é c.txt")).toBe("+c");
    expect(await readDiff(git, folder, "link")).toContain("can't be shown");
    expect(await readDiff(git, folder, "../../etc/hosts")).toBe("");
});
