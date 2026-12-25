import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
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
    const profile = file(
        "profile.sb",
        sandboxProfile({
            protectedPaths: [join(root, "data")],
            startupPaths: [join(root, "startup")],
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

    it("refuses programs that act from outside of it", () => {
        expect(run("osascript -e 1").stdout).toBe("");
        expect(run("security list-keychains").stdout).toBe("");
    });
});
