import { spawn } from "node:child_process";
import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { isNewer, latestVersion, swapWhenGone, Updates } from "./updates";

it("compares versions as numbers", () => {
    expect(isNewer("0.10.0", "0.9.9")).toBe(true);
    expect(isNewer("1.0.0", "1.0.0")).toBe(false);
    expect(isNewer("0.9.9", "1.0.0")).toBe(false);
});

const serve = async (
    answers: Record<string, { status?: number; to?: string; body?: string }>,
) => {
    const server = createServer((request, response) => {
        const {
            status = 200,
            to,
            body,
        } = answers[request.url!] ?? {
            status: 404,
        };
        response.writeHead(status, to ? { Location: to } : {}).end(body);
    });
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    const { port } = server.address() as AddressInfo;
    return { url: `http://127.0.0.1:${port}`, close: () => server.close() };
};

it("only takes a release of Kuma for one", async () => {
    const site = await serve({
        "/a/latest": { status: 302, to: "https://x/releases/tag/kuma-v0.3.0" },
        "/b/latest": {
            status: 302,
            to: "https://x/releases/tag/linlin-v9.0.0",
        },
    });
    expect(await latestVersion(`${site.url}/a`)).toBe("0.3.0");
    expect(await latestVersion(`${site.url}/b`)).toBeNull();
    site.close();
});

it("refuses a download that isn't the released file", async () => {
    const name = `Kuma-${process.arch}.dmg`;
    const site = await serve({
        "/latest": { status: 302, to: "/tag/kuma-v0.3.0" },
        "/download/kuma-v0.3.0/SHA256SUMS.txt": {
            body: `${"0".repeat(64)}  ${name}\n`,
        },
        [`/download/kuma-v0.3.0/${name}`]: { body: "something else" },
    });
    const folder = mkdtempSync(join(tmpdir(), "kuma-"));
    const app = join(folder, "Kuma.app");
    const updates = new Updates({
        version: "0.2.0",
        app,
        folder: join(folder, "updates"),
        releases: site.url,
        changed: () => undefined,
        quit: () => undefined,
    });
    await updates.check();
    expect(updates.state()).toMatchObject({
        next: "0.3.0",
        status: "available",
    });
    await expect(updates.download()).rejects.toThrow("isn't the released file");
    expect(updates.state().status).toBe("available");
    expect(existsSync(`${app}.new`)).toBe(false);
    site.close();
});

it("swaps the two once Kuma is gone", async () => {
    const app = join(mkdtempSync(join(tmpdir(), "kuma-")), "Kuma.app");
    for (const [path, text] of [
        [app, "old"],
        [`${app}.new`, "new"],
    ] as const) {
        mkdirSync(path);
        writeFileSync(join(path, "version"), text);
    }
    const kuma = spawn("/bin/sleep", ["30"]);
    const swap = swapWhenGone(kuma.pid!, app, true);
    const swapped = new Promise((done) => swap.on("exit", done));
    await new Promise((done) => setTimeout(done, 300));
    expect(readFileSync(join(app, "version"), "utf8")).toBe("old");
    kuma.kill();
    await swapped;
    expect(readFileSync(join(app, "version"), "utf8")).toBe("new");
    expect(existsSync(`${app}.old`)).toBe(false);
});
