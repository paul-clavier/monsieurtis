import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";

const run = (program: string, ...args: string[]) =>
    execFileSync(program, args, { stdio: ["ignore", "ignore", "pipe"] });

/** An icon as macOS wants it, in all its sizes. `folder` is for what it takes. */
export const makeIcon = (png: string, icns: string, folder: string) => {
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
