/**
 * Builds Kuma as people download it: `release/Kuma-<arch>.dmg`, and the
 * checksums that the installer reads. macOS only.
 *
 *   bun run package                 for this computer
 *   bun run package arm64 x64       for both kinds of Mac
 *
 * Nothing of this computer goes in: the app is what the sources and `bun.lock`
 * say, and a build with an env file next to it is refused.
 */
import { packager } from "@electron/packager";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
    chmodSync,
    cpSync,
    existsSync,
    globSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    renameSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout } from "node:timers/promises";
import { makeIcon } from "./icon";

const ARCHS = ["arm64", "x64"] as const;
type Arch = (typeof ARCHS)[number];

const root = resolve(import.meta.dirname, "..");
const repo = resolve(root, "../..");
const release = join(root, "release");

const run = (program: string, args: string[], cwd = root) =>
    execFileSync(program, args, { cwd, stdio: "inherit" });

// macOS sometimes refuses for a moment, while it still reads the new files.
const makeImage = async (folder: string, dmg: string, tries = 5) => {
    try {
        run("hdiutil", [
            "create",
            "-volname",
            "Kuma",
            "-srcfolder",
            folder,
            "-format",
            "UDZO",
            "-ov",
            dmg,
        ]);
    } catch (error) {
        if (tries === 1) throw error;
        await setTimeout(10_000);
        await makeImage(folder, dmg, tries - 1);
    }
};

const readJson = <T>(file: string) =>
    JSON.parse(readFileSync(file, "utf8")) as T;

const { version } = readJson<{ version: string }>(join(root, "package.json"));
const electronVersion = readJson<{ version: string }>(
    createRequire(import.meta.url).resolve("electron/package.json"),
).version;

const wanted = process.argv.slice(2);
const archs = ARCHS.filter((arch) =>
    wanted.length > 0 ? wanted.includes(arch) : arch === process.arch,
);
if (process.platform !== "darwin" || archs.length === 0)
    throw new Error("Usage, on a Mac: bun run package [arm64] [x64]");

/** Vite puts what is in these files in the app. */
const checkEnv = () => {
    for (const name of readdirSync(root)) {
        if (!name.startsWith(".env")) continue;
        if (
            /^[ \t]*[^#\s][^=\n]*=[ \t]*\S/m.test(
                readFileSync(join(root, name), "utf8"),
            )
        )
            throw new Error(
                `${name} has values: move it away to build a release`,
            );
    }
};

/** The app's folder: what was built, and the packages it needs at the lock's versions. */
const stage = (work: string, arch: Arch): string => {
    const folder = join(work, arch);
    const kuma = "apps/kuma";
    const manifests = readJson<{ workspaces: { packages: string[] } }>(
        join(repo, "package.json"),
    )
        .workspaces.packages.flatMap((pattern) =>
            globSync(`${pattern}/package.json`, { cwd: repo }),
        )
        .concat("package.json", "bun.lock");
    for (const file of manifests)
        cpSync(join(repo, file), join(folder, file), { recursive: true });
    run(
        "bun",
        [
            "install",
            "--frozen-lockfile",
            "--production",
            "--ignore-scripts",
            "--linker=hoisted",
            "--filter=kuma",
            "--os=darwin",
            `--cpu=${arch}`,
        ],
        folder,
    );
    // The workspaces were only there for the lock.
    for (const file of manifests) rmSync(join(folder, file));
    for (const name of ["cli", "lib"])
        rmSync(join(folder, name), { recursive: true, force: true });
    for (const name of readdirSync(join(folder, "apps")))
        if (name !== "kuma")
            rmSync(join(folder, "apps", name), {
                recursive: true,
                force: true,
            });
    rmSync(join(folder, kuma, "services"), { recursive: true, force: true });

    for (const name of ["main", "preload", "renderer", "remote"])
        cpSync(join(root, "dist", name), join(folder, kuma, "dist", name), {
            recursive: true,
        });
    writeFileSync(
        join(folder, "package.json"),
        JSON.stringify({
            name: "kuma",
            productName: "Kuma",
            version,
            type: "module",
            main: `./${kuma}/dist/main/index.js`,
        }),
    );
    writeFileSync(
        join(folder, kuma, "package.json"),
        JSON.stringify({ name: "kuma", version, type: "module" }),
    );
    const helper = `node_modules/node-pty/prebuilds/darwin-${arch}/spawn-helper`;
    const helpers = [folder, join(folder, kuma)]
        .map((at) => join(at, helper))
        .filter(existsSync);
    // What is for other computers, and what nothing reads.
    for (const file of globSync(
        [
            "**/node_modules/node-pty/{deps,src,third_party}",
            `**/prebuilds/!(darwin-${arch})`,
            "**/*.{js,mjs,cjs}.map",
            "**/*.d.{ts,mts,cts}",
            "**/*.d.{ts,mts,cts}.map",
        ],
        { cwd: folder },
    ))
        rmSync(join(folder, file), { recursive: true, force: true });
    if (helpers.length === 0) throw new Error("node-pty has no build for it");
    // Package managers drop the permission that this program needs to start.
    for (const file of helpers) chmodSync(file, 0o755);
    return folder;
};

/** macOS warns about an app with parts for Intel, even ones that never run. */
const checkArch = (app: string, arch: Arch) => {
    const other = arch === "arm64" ? "x86_64" : "arm64";
    const wrong = execFileSync(
        "find",
        [app, "-type", "f", "-exec", "file", "{}", "+"],
        {
            encoding: "utf8",
            maxBuffer: 64 * 1024 * 1024,
        },
    )
        .split("\n")
        .filter((line) => line.includes("Mach-O") && line.includes(other));
    if (wrong.length > 0)
        throw new Error(`Not for ${arch}:\n${wrong.join("\n")}`);
};

const pack = async (work: string, arch: Arch) => {
    const icon = join(work, "Kuma.icns");
    if (!existsSync(icon))
        makeIcon(join(root, "resources/icon.png"), icon, work);
    const [out] = await packager({
        dir: stage(work, arch),
        out: join(work, "out"),
        name: "Kuma",
        platform: "darwin",
        arch,
        electronVersion,
        appVersion: version,
        appBundleId: "com.monsieurtis.kuma",
        appCategoryType: "public.app-category.productivity",
        icon,
        // Pi, the `kuma` CLI and Modal's files are run from their paths.
        asar: false,
        // Done above, from the lock.
        prune: false,
        quiet: true,
    });
    if (!out) throw new Error("No app was made");
    const app = join(out, "Kuma.app");
    // Apple Silicon runs nothing unsigned. This says nothing of who made it.
    run("codesign", ["--force", "--deep", "--sign", "-", app]);
    run("codesign", ["--verify", "--deep", "--strict", app]);

    checkArch(app, arch);

    const image = join(work, `image-${arch}`);
    mkdirSync(image);
    renameSync(app, join(image, "Kuma.app"));
    symlinkSync("/Applications", join(image, "Applications"));
    const dmg = join(release, `Kuma-${arch}.dmg`);
    await makeImage(image, dmg);
};

checkEnv();
run("bun", ["run", "build"]);
rmSync(release, { recursive: true, force: true });
mkdirSync(release);
const work = mkdtempSync(join(tmpdir(), "kuma-package-"));
try {
    for (const arch of archs) await pack(work, arch);
} finally {
    rmSync(work, { recursive: true, force: true });
}
const sums = archs.map((arch) => {
    const name = `Kuma-${arch}.dmg`;
    const hash = createHash("sha256")
        .update(readFileSync(join(release, name)))
        .digest("hex");
    return `${hash}  ${name}\n`;
});
writeFileSync(join(release, "SHA256SUMS.txt"), sums.join(""));
process.stdout.write(`Kuma ${version}: ${release}\n`);
