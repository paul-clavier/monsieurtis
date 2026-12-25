/**
 * New versions of the app. Each is a GitHub release of the repository: it is
 * looked for now and then, downloaded when the user asks, checked against the
 * release's checksums, and put in place of this one when Kuma restarts.
 */
import type { ReleaseState } from "#shared/types";
import { execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { accessSync, constants, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { open, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { promisify } from "node:util";

export const RELEASES = "https://github.com/paul-clavier/monsieurtis/releases";

const EVERY_MS = 4 * 60 * 60_000;
const TAG = /\/tag\/kuma-v(\d+\.\d+\.\d+)$/;

const run = promisify(execFile);

export const isNewer = (version: string, than: string): boolean => {
    const [a, b] = [version, than].map((v) => v.split(".").map(Number));
    for (const i of [0, 1, 2])
        if (a![i] !== b![i]) return (a![i] ?? 0) > (b![i] ?? 0);
    return false;
};

/** The version of the last release, or null when it isn't Kuma's. */
export const latestVersion = async (
    releases: string,
): Promise<string | null> => {
    const response = await fetch(`${releases}/latest`, {
        redirect: "manual",
        signal: AbortSignal.timeout(15_000),
    });
    return TAG.exec(response.headers.get("location") ?? "")?.[1] ?? null;
};

/** Waits for Kuma to be gone, then swaps the two. The old one is put back if that fails. */
const SWAP = `
n=0
while kill -0 "$1" 2>/dev/null; do
    n=$((n + 1))
    [ "$n" -gt 300 ] && exit 1
    sleep 0.2
done
rm -rf "$2.old"
mv "$2" "$2.old" || exit 1
if mv "$2.new" "$2"; then rm -rf "$2.old"; else mv "$2.old" "$2"; fi
[ -n "$3" ] || open "$2"
`;

/** `quiet`: doesn't open it afterwards. */
export const swapWhenGone = (pid: number, app: string, quiet = false) =>
    spawn(
        "/bin/sh",
        ["-c", SWAP, "kuma-update", String(pid), app, quiet ? "1" : ""],
        { detached: true, stdio: "ignore" },
    );

export class Updates {
    private current: ReleaseState;
    private timer: NodeJS.Timeout | null = null;

    constructor(
        private readonly options: {
            version: string;
            /** The app's own bundle. Null: run from the sources. */
            app: string | null;
            /** Where a download is kept until it is in place. */
            folder: string;
            releases: string;
            changed: () => void;
            quit: () => void;
        },
    ) {
        this.current = {
            version: options.version,
            next: null,
            status: "idle",
            error: null,
        };
    }

    state = (): ReleaseState => this.current;

    private become(change: Partial<ReleaseState>) {
        this.current = { ...this.current, ...change };
        this.options.changed();
    }

    watch() {
        if (!this.options.app || this.timer) return;
        const look = () => void this.check().catch(() => undefined);
        look();
        this.timer = setInterval(look, EVERY_MS);
        this.timer.unref();
    }

    async check(): Promise<string | null> {
        if (!["idle", "available"].includes(this.current.status))
            return this.current.next;
        const latest = await latestVersion(this.options.releases).catch(() => {
            throw new Error("GitHub can't be reached");
        });
        if (latest && isNewer(latest, this.options.version))
            this.become({ next: latest, status: "available", error: null });
        return this.current.next;
    }

    /** Downloads it, and puts it next to this one. */
    async download() {
        const { app, folder, releases } = this.options;
        const { next, status } = this.current;
        if (!next || status !== "available") return;
        if (!app) throw new Error("This Kuma runs from its sources");
        try {
            accessSync(dirname(app), constants.W_OK);
        } catch {
            throw new Error("Move Kuma to your Applications folder first");
        }
        this.become({ status: "downloading", error: null });
        mkdirSync(folder, { recursive: true });
        // Its own each time: an image that stayed mounted is in the way.
        const work = mkdtempSync(join(folder, "update-"));
        const image = join(work, "image");
        try {
            mkdirSync(image);
            const from = `${releases}/download/kuma-v${next}`;
            const name = `Kuma-${process.arch}.dmg`;
            const file = join(work, name);
            const sums = await fetch(`${from}/SHA256SUMS.txt`);
            if (!sums.ok) throw new Error("The download failed");
            const expected = (await sums.text())
                .split("\n")
                .find((line) => line.endsWith(`  ${name}`))
                ?.split(" ")[0];
            if (!expected || (await save(`${from}/${name}`, file)) !== expected)
                throw new Error("The download isn't the released file");
            await run("/usr/bin/hdiutil", [
                "attach",
                "-quiet",
                "-nobrowse",
                "-readonly",
                "-mountpoint",
                image,
                file,
            ]);
            try {
                rmSync(`${app}.new`, { recursive: true, force: true });
                await run("/usr/bin/ditto", [
                    join(image, "Kuma.app"),
                    `${app}.new`,
                ]);
            } finally {
                // It is copied: one that stays mounted is no failure.
                await run("/usr/bin/hdiutil", [
                    "detach",
                    "-quiet",
                    "-force",
                    image,
                ]).catch(() => undefined);
            }
            await run("/usr/bin/codesign", [
                "--verify",
                "--deep",
                `${app}.new`,
            ]);
            this.become({ status: "ready" });
        } catch (error) {
            rmSync(`${app}.new`, { recursive: true, force: true });
            this.become({
                status: "available",
                error: (error as Error).message.split("\n")[0]!,
            });
            throw error;
        } finally {
            await rm(folder, { recursive: true, force: true }).catch(
                () => undefined,
            );
        }
    }

    restart() {
        const { app, quit } = this.options;
        if (!app || this.current.status !== "ready") return;
        swapWhenGone(process.pid, app).unref();
        quit();
    }
}

/** Downloads a file, and returns its SHA-256. */
const save = async (url: string, file: string): Promise<string> => {
    const response = await fetch(url);
    if (!response.ok || !response.body) throw new Error("The download failed");
    const hash = createHash("sha256");
    const target = await open(file, "w");
    try {
        for await (const chunk of response.body) {
            hash.update(chunk);
            await target.write(chunk);
        }
    } finally {
        await target.close();
    }
    return hash.digest("hex");
};
