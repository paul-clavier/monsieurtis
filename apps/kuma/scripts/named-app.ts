/**
 * macOS shows the name and icon of the app bundle that runs, which from the
 * sources is Electron's. Makes a copy of it named Kuma, once per version of
 * Electron and of the icon, and prints the program to run.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
    existsSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    renameSync,
    rmSync,
    writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const run = (program: string, ...args: string[]) =>
    execFileSync(program, args, { stdio: ["ignore", "ignore", "pipe"] });

const rename = (bundle: string, name: string, id: string) => {
    const plist = join(bundle, "Contents/Info.plist");
    for (const [key, value] of [
        ["CFBundleName", name],
        ["CFBundleDisplayName", name],
        ["CFBundleIdentifier", id],
    ] as const)
        run("plutil", "-replace", key, "-string", value, plist);
};

const makeIcon = (png: string, icns: string, folder: string) => {
    const set = join(folder, "Kuma.iconset");
    mkdirSync(set);
    for (const size of [16, 32, 128, 256])
        for (const scale of [1, 2]) {
            const pixels = String(size * scale);
            const file = `icon_${size}x${size}${scale === 2 ? "@2x" : ""}.png`;
            run("sips", "-z", pixels, pixels, png, "--out", join(set, file));
        }
    run("iconutil", "-c", "icns", set, "-o", icns);
    rmSync(set, { recursive: true });
};

const make = (): string => {
    const electron = dirname(
        createRequire(import.meta.url).resolve("electron/package.json"),
    );
    const { version } = JSON.parse(
        readFileSync(join(electron, "package.json"), "utf8"),
    ) as { version: string };
    const png = join(root, "resources/icon.png");
    const stamp = createHash("sha256")
        .update(version)
        .update(readFileSync(png))
        .update(readFileSync(import.meta.filename))
        .digest("hex");

    const folder = join(root, "dist/app");
    const app = join(folder, "Kuma.app");
    const stampFile = join(folder, "stamp");
    // Its name stays Electron's: that's how Electron knows it isn't packaged.
    const program = join(app, "Contents/MacOS/Electron");
    if (existsSync(program) && existsSync(stampFile))
        if (readFileSync(stampFile, "utf8") === stamp) return program;

    const work = join(root, "dist/app-new");
    rmSync(work, { recursive: true, force: true });
    mkdirSync(work, { recursive: true });
    const copy = join(work, "Kuma.app");
    run("cp", "-cR", join(electron, "dist/Electron.app"), copy);
    rename(copy, "Kuma", "com.monsieurtis.kuma");
    makeIcon(png, join(copy, "Contents/Resources/electron.icns"), work);

    const frameworks = join(copy, "Contents/Frameworks");
    for (const file of readdirSync(frameworks)) {
        const kind = /^Electron Helper(.*)\.app$/.exec(file)?.[1];
        if (kind === undefined) continue;
        const suffix = kind.replace(/[^A-Za-z]/g, "").toLowerCase();
        const helper = join(frameworks, file);
        rename(
            helper,
            `Kuma Helper${kind}`,
            `com.monsieurtis.kuma.helper${suffix && `.${suffix}`}`,
        );
        run("codesign", "--force", "--sign", "-", helper);
    }
    run("codesign", "--force", "--sign", "-", copy);

    writeFileSync(join(work, "stamp"), stamp);
    rmSync(folder, { recursive: true, force: true });
    renameSync(work, folder);
    return program;
};

// Elsewhere, electron-vite finds Electron by itself.
if (process.platform === "darwin") process.stdout.write(make());
