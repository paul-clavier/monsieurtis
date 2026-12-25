import { spawnSync } from "node:child_process";
import {
    mkdirSync,
    mkdtempSync,
    readFileSync,
    realpathSync,
    symlinkSync,
    writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { wayThrough } from "./laptop-logins";
import { sandboxProfile } from "./sandbox";

// Runs the real thing: only macOS has it.
describe.runIf(process.platform === "darwin")("the terminal's sandbox", () => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), "kuma-sandbox-")));
    const file = (path: string, content: string) => {
        mkdirSync(join(root, path, ".."), { recursive: true });
        writeFileSync(join(root, path), content);
        return join(root, path);
    };
    file("data/secret", "secret");
    file("data/skills/skill", "skill");
    file("data/workspace/file", "mine");
    file("config/gh/login", "secret");
    file("dotfiles/zshrc", "mine");
    symlinkSync(join(root, "dotfiles/zshrc"), join(root, "zshrc"));
    const profile = file(
        "profile.sb",
        sandboxProfile({
            protectedPaths: [join(root, "data"), join(root, "config/gh")],
            startupPaths: [
                join(root, "startup"),
                ...wayThrough(join(root, "zshrc")),
            ],
            readablePaths: [join(root, "data/skills")],
            allowedPaths: [join(root, "data/workspace")],
        }),
    );
    const run = (command: string) =>
        spawnSync(
            "/usr/bin/sandbox-exec",
            ["-f", profile, "/bin/bash", "-c", command],
            { encoding: "utf8", cwd: root },
        );

    it("hides protected paths, with their exceptions", () => {
        expect(run("cat data/secret").stdout).toBe("");
        expect(run("cat data/skills/skill").stdout).toBe("skill");
        expect(run("echo x > data/skills/skill").status).not.toBe(0);
        expect(
            run("echo new > data/workspace/file; cat data/workspace/file")
                .stdout,
        ).toBe("new\n");
    });

    it("lets git work in an exception, without listing what is around", () => {
        const git = run("cd data/workspace && git init -q && git status -s");
        expect(git.stdout).toBe("?? file\n");
        expect(run("ls data").stdout).toBe("");
    });

    it("keeps what is protected in its place", () => {
        run("mv config moved; cat moved/gh/login > stolen");
        expect(readFileSync(join(root, "config/gh/login"), "utf8")).toBe(
            "secret",
        );
        expect(run("cat moved/gh/login").stdout).toBe("");
        // The rest of that folder is as usual.
        expect(run("echo x > config/other; cat config/other").stdout).toBe(
            "x\n",
        );
    });

    it("doesn't let a link to a startup file be replaced", () => {
        run("mv zshrc old; echo bad > zshrc; ln -sfn /dev/null zshrc");
        expect(readFileSync(join(root, "zshrc"), "utf8")).toBe("mine");
    });

    it("refuses programs that act from outside of it", () => {
        expect(run("osascript -e 1").stdout).toBe("");
        expect(run("security list-keychains").stdout).toBe("");
    });
});
