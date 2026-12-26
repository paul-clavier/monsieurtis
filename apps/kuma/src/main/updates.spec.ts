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
import { isNewer, latestRelease, swapWhenGone, Updates } from "./updates";

interface Answer {
    status?: number;
    to?: string;
    body?: string;
}

it("compares versions as numbers", () => {
    expect(isNewer("0.10.0", "0.9.9")).toBe(true);
    expect(isNewer("1.0.0", "1.0.0")).toBe(false);
    expect(isNewer("0.9.9", "1.0.0")).toBe(false);
});

const serve = async (answer: (url: string, token?: string) => Answer) => {
    const server = createServer(({ url, headers }, response) => {
        const { status = 200, to, body } = answer(url!, headers.authorization);
        response.writeHead(status, to ? { Location: to } : {}).end(body);
    });
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    const { port } = server.address() as AddressInfo;
    return { url: `http://127.0.0.1:${port}`, close: () => server.close() };
};

const latest = (sha256: string, version = "0.3.0") =>
    JSON.stringify({ version, sha256: { arm64: sha256, x64: sha256 } });

const updater = (releases: string, token: string | null) => {
    const folder = mkdtempSync(join(tmpdir(), "kuma-"));
    const app = join(folder, "Kuma.app");
    const updates = new Updates({
        version: "0.2.0",
        app,
        folder: join(folder, "updates"),
        releases,
        token: () => Promise.resolve(token),
        changed: () => undefined,
        quit: () => undefined,
    });
    return { app, updates };
};

it("only takes a version for one", async () => {
    let body = latest("0");
    let status = 200;
    const site = await serve(() => ({ status, body }));
    expect(await latestRelease(site.url)).toMatchObject({ version: "0.3.0" });
    body = latest("0", "../0.3.0");
    expect(await latestRelease(site.url)).toBeNull();
    status = 404;
    expect(await latestRelease(site.url)).toBeNull();
    status = 500;
    await expect(latestRelease(site.url)).rejects.toThrow();
    site.close();
});

it("refuses a download that isn't the released file", async () => {
    const seen: (string | undefined)[] = [];
    // Another host than the site's, as far as `fetch` is concerned.
    const files = await serve((_url, token) => {
        seen.push(token);
        return { body: "something else" };
    });
    const site = await serve((url, token) => {
        if (url === "/latest") return { body: latest("0".repeat(64)) };
        seen.push(token);
        return { status: 302, to: `${files.url}/image` };
    });
    const { app, updates } = updater(site.url, "mine");
    await updates.check();
    expect(updates.state()).toMatchObject({
        next: "0.3.0",
        status: "available",
    });
    await expect(updates.download()).rejects.toThrow("isn't the released file");
    // The files' host never gets the token.
    expect(seen).toEqual(["Bearer mine", undefined]);
    expect(updates.state().status).toBe("available");
    expect(existsSync(`${app}.new`)).toBe(false);
    site.close();
    files.close();
});

it("downloads for someone who signed in", async () => {
    const site = await serve((url) =>
        url === "/latest" ? { body: latest("0") } : { status: 401 },
    );
    const nobody = updater(site.url, null).updates;
    await nobody.check();
    await expect(nobody.download()).rejects.toThrow("Sign in to MonsieurTis");
    const refused = updater(site.url, "old").updates;
    await refused.check();
    await expect(refused.download()).rejects.toThrow("Sign out of MonsieurTis");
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
