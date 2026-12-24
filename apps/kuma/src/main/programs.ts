/**
 * The programs Kuma's accesses run with: its own copies, whatever is on this
 * computer. Each is downloaded once, from its publisher, and checked.
 */
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { createWriteStream, existsSync } from "node:fs";
import { chmod, mkdir, rename, rm } from "node:fs/promises";
import { join } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { paths } from "./paths";

export type ProgramName = "gh" | "git" | "kubectl";

interface Release {
    version: string;
    /** Where the program is in what was downloaded. */
    binary: (platform: string) => string;
    /** By platform: the address, and its SHA-256. */
    files: Record<string, [url: string, sha256: string]>;
}

const gh = "https://github.com/cli/cli/releases/download/v2.108.0/gh_2.108.0";
const git =
    "https://github.com/desktop/dugite-native/releases/download/v2.56.1-1/dugite-native-v2.56.1-43cd244";
const kubectl = "https://dl.k8s.io/release/v1.38.0/bin";

const RELEASES: Record<ProgramName, Release> = {
    gh: {
        version: "2.108.0",
        binary: (platform) =>
            `gh_2.108.0_${platform.replace("darwin", "macOS").replace("-", "_").replace("x64", "amd64")}/bin/gh`,
        files: {
            "darwin-arm64": [
                `${gh}_macOS_arm64.zip`,
                "1d64e18a3b08c9c22109179b4c7e71efee59851afdcf36a67f0dbedbb77dc509",
            ],
            "darwin-x64": [
                `${gh}_macOS_amd64.zip`,
                "6cbee34b495083414c5d24539741b1cd0628ac96f8ee1007ca205f1a4a3f50c4",
            ],
            "linux-arm64": [
                `${gh}_linux_arm64.tar.gz`,
                "46bb1b078dc84ce817b6a14dc1eeb3e1d7c7e6c16f61a84b73ed8a2f4466df02",
            ],
            "linux-x64": [
                `${gh}_linux_amd64.tar.gz`,
                "09e70fd99387e52be0194131aafbac111d3404970ccc0a936f77654bba5f691e",
            ],
        },
    },
    // The build GitHub Desktop ships: it works from any folder.
    git: {
        version: "2.56.1",
        binary: () => "bin/git",
        files: {
            "darwin-arm64": [
                `${git}-macOS-arm64.tar.gz`,
                "50d3cc0c2370304a137f52083912607b458fd05b2e1fed323379a8d264b5582a",
            ],
            "darwin-x64": [
                `${git}-macOS-x64.tar.gz`,
                "4522e2bdcc52c8f205f5fe561d337a24fa0a16d190ac47eb85fcc09a5fdb9da4",
            ],
            "linux-arm64": [
                `${git}-ubuntu-arm64.tar.gz`,
                "6b6ee4dd181bc513d4a5b63be9ddfd11c629c870a6bcd4fa5485ab9348f6e8be",
            ],
            "linux-x64": [
                `${git}-ubuntu-x64.tar.gz`,
                "ec5d29407d0cf0a0cbd00bbd89b79a91a8213c03581893fcc5e3709387c9ca19",
            ],
        },
    },
    kubectl: {
        version: "1.38.0",
        binary: () => "kubectl",
        files: {
            "darwin-arm64": [
                `${kubectl}/darwin/arm64/kubectl`,
                "6a684d35df8804a63611144380b918cbcc0874a316f0c41917fbb1c167b2b978",
            ],
            "darwin-x64": [
                `${kubectl}/darwin/amd64/kubectl`,
                "6794699814a5bb1f461b8ce06b6c4edde128273810d683032be8a2a752496f68",
            ],
            "linux-arm64": [
                `${kubectl}/linux/arm64/kubectl`,
                "221b7e17e75568a6b65f8c73e8c2db5392784c0083328b83e9c80e603817eee0",
            ],
            "linux-x64": [
                `${kubectl}/linux/amd64/kubectl`,
                "1926169e7cc6b4db41157ea544fb523ef2bf610602d2685839e5628fea9c6cdd",
            ],
        },
    },
};

const platform = `${process.platform}-${process.arch}`;

export const programFolder = (name: ProgramName): string =>
    join(paths.programs, `${name}-${RELEASES[name].version}`);

const programPath = (name: ProgramName): string =>
    join(programFolder(name), RELEASES[name].binary(platform));

const extract = (archive: string, folder: string) =>
    new Promise<void>((resolve, reject) => {
        // macOS's tar reads zip files too.
        const child = spawn("/usr/bin/tar", ["-xf", archive, "-C", folder]);
        child.on("error", reject);
        child.on("close", (code) =>
            code === 0
                ? resolve()
                : reject(new Error("The download can't be opened")),
        );
    });

const download = async (name: ProgramName): Promise<void> => {
    const file = RELEASES[name].files[platform];
    if (!file) throw new Error(`${name} isn't available for this computer`);
    const [url, sha256] = file;
    const folder = programFolder(name);
    const partial = `${folder}.partial`;
    await rm(partial, { recursive: true, force: true });
    await mkdir(partial, { recursive: true });
    try {
        const response = await fetch(url).catch(() => null);
        if (!response?.ok || !response.body)
            throw new Error(`${name} could not be downloaded`);
        const hash = createHash("sha256");
        const isArchive = /\.(zip|tar\.gz)$/.test(url);
        const target = join(partial, isArchive ? "archive" : name);
        await pipeline(
            Readable.fromWeb(response.body as never),
            new Transform({
                transform(chunk: Buffer, _encoding, done) {
                    hash.update(chunk);
                    done(null, chunk);
                },
            }),
            createWriteStream(target),
        );
        if (hash.digest("hex") !== sha256)
            throw new Error(`${name} isn't the file its publisher released`);
        if (isArchive) {
            await extract(target, partial);
            await rm(target);
        } else await chmod(target, 0o755);
        await rename(partial, folder);
    } finally {
        await rm(partial, { recursive: true, force: true });
    }
};

const downloads = new Map<ProgramName, Promise<void>>();

/** The program's path, once it is there. */
export const ensureProgram = async (name: ProgramName): Promise<string> => {
    const path = programPath(name);
    if (existsSync(path)) return path;
    let running = downloads.get(name);
    if (!running) {
        running = download(name).finally(() => downloads.delete(name));
        downloads.set(name, running);
    }
    await running;
    return path;
};
