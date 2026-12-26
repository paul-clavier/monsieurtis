/**
 * New versions of the app. They are on Kuma's site: a new one is
 * looked for now and then, downloaded when the user asks, in the name of their
 * MonsieurTis account, checked against the release's checksum, and put in place of this one when Kuma restarts.
 */
import type { ReleaseState } from "#shared/types";
import { execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { accessSync, constants, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { open, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { promisify } from "node:util";

export const RELEASES = "https://kuma.monsieurtis.com/releases";

const EVERY_MS = 4 * 60 * 60_000;
const VERSION = /^\d+\.\d+\.\d+$/;

interface Release {
    version: string;
    /** Of the disk image of each kind of Mac. */
    sha256: Partial<Record<string, string>>;
}

const run = promisify(execFile);

export const isNewer = (version: string, than: string): boolean => {
    const [a, b] = [version, than].map((v) => v.split(".").map(Number));
    for (const i of [0, 1, 2])
        if (a![i] !== b![i]) return (a![i] ?? 0) > (b![i] ?? 0);
    return false;
};

/** The last release, or null when there is none yet. */
export const latestRelease = async (
    releases: string,
): Promise<Release | null> => {
    const response = await fetch(`${releases}/latest`, {
        signal: AbortSignal.timeout(30_000),
    });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`${response.status}`);
    const { version, sha256 } = (await response.json()) as Partial<Release>;
    // It ends up in an address.
    return version && VERSION.test(version) && sha256
        ? { version, sha256 }
        : null;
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
    private latest: Release | null = null;
    private timer: NodeJS.Timeout | null = null;

    constructor(
        private readonly options: {
            version: string;
            /** The app's own bundle. Null: run from the sources. */
            app: string | null;
            /** Where a download is kept until it is in place. */
            folder: string;
            releases: string;
            /** Of the user's account. Null: nobody is signed in. */
            token: () => Promise<string | null>;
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
        const latest = await latestRelease(this.options.releases).catch(() => {
            throw new Error("Kuma's site can't be reached");
        });
        if (latest && isNewer(latest.version, this.options.version)) {
            this.latest = latest;
            this.become({
                next: latest.version,
                status: "available",
                error: null,
            });
        }
        return this.current.next;
    }

    /** Downloads it, and puts it next to this one. */
    async download() {
        const { app, folder, releases } = this.options;
        const { latest } = this;
        if (!latest || this.current.status !== "available") return;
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
            const token = await this.options.token();
            if (!token) throw new Error("Sign in to MonsieurTis first");
            const file = join(work, "Kuma.dmg");
            const url = `${releases}/${latest.version}/${process.arch}`;
            const expected = latest.sha256[process.arch];
            if (!expected || (await save(url, token, file)) !== expected)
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
const save = async (
    url: string,
    token: string,
    file: string,
): Promise<string> => {
    // It is sent on to where the file is, on another host: `fetch` drops the
    // token on the way.
    const response = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
    });
    if (response.status === 401 || response.status === 403)
        throw new Error("Sign out of MonsieurTis, and in again");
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
