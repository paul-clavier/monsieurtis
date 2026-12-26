import { mkdirSync, mkdtempSync, realpathSync, symlinkSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { startupPaths, wayThrough } from "./laptop-logins";

afterEach(() => vi.unstubAllEnvs());

const root = realpathSync(mkdtempSync(join(tmpdir(), "kuma-links-")));

it("finds each link on the way to a file", () => {
    mkdirSync(join(root, "dotfiles/config"), { recursive: true });
    symlinkSync("dotfiles/config", join(root, "config"));
    symlinkSync("../hop", join(root, "dotfiles/config/git"));
    symlinkSync("/etc/hosts", join(root, "dotfiles/hop"));
    expect(wayThrough(join(root, "config/git"))).toEqual([
        join(root, "config/git"),
        join(root, "dotfiles/config/git"),
        join(root, "dotfiles/hop"),
        realpathSync("/etc/hosts"),
    ]);
});

it("ends on links that go round in circles", () => {
    symlinkSync("b", join(root, "a"));
    symlinkSync("a", join(root, "b"));
    expect(wayThrough(join(root, "a"))).toContain(join(root, "b"));
});

it("counts the user's program folders, and never the whole home", () => {
    const own = join(homedir(), "tools-of-mine");
    vi.stubEnv("PATH", `${own}:${homedir()}:${homedir()}/:/usr/bin::.`);
    expect(startupPaths()).toContain(own);
    expect(startupPaths()).not.toContain(homedir());
    expect(startupPaths()).not.toContain(`${homedir()}/`);
});
