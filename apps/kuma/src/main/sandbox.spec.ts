import { spawnSync } from "node:child_process";
import {
    chmodSync,
    mkdirSync,
    mkdtempSync,
    realpathSync,
    writeFileSync,
} from "node:fs";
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
    const blocked = file("bin/blocked", "#!/bin/sh\necho ran\n");
    const allowed = file("bin/allowed", "#!/bin/sh\necho ran\n");
    chmodSync(blocked, 0o755);
    chmodSync(allowed, 0o755);
    file("data/secret", "secret");
    file("data/skills/skill", "skill");
    file("data/workspace/file", "mine");
    const profile = file(
        "profile.sb",
        sandboxProfile({
            blockedBinaries: ["blocked"],
            protectedPaths: [join(root, "data")],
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

    it("refuses a CLI that isn't granted, however it is started", () => {
        expect(run("bin/allowed").stdout).toBe("ran\n");
        expect(run("bin/blocked").status).not.toBe(0);
        expect(run(`env ${blocked}`).stdout).toBe("");
    });

    it("hides protected paths, with their exceptions", () => {
        expect(run("cat data/secret").stdout).toBe("");
        expect(run("cat data/skills/skill").stdout).toBe("skill");
        expect(run("echo x > data/skills/skill").status).not.toBe(0);
        expect(
            run("echo new > data/workspace/file; cat data/workspace/file")
                .stdout,
        ).toBe("new\n");
    });

    it("refuses programs that act from outside of it", () => {
        expect(run("osascript -e 1").stdout).toBe("");
        expect(run("security list-keychains").stdout).toBe("");
    });
});
