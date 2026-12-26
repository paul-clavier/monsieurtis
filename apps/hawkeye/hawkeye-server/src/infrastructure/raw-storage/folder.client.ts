import type { RawStorage } from "@/domain/source/raw-storage.client";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";

/** For a laptop. */
export class FolderRawStorage implements RawStorage {
    constructor(private readonly folder: string) {}

    async put(key: string, content: string): Promise<void> {
        const path = this.pathOf(key);
        await mkdir(dirname(path), { recursive: true });
        // Never half a file, even when stopped in the middle.
        await writeFile(`${path}.part`, gzipSync(content));
        await rename(`${path}.part`, path);
    }

    async get(key: string): Promise<string | null> {
        try {
            return gunzipSync(await readFile(this.pathOf(key))).toString();
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
            throw error;
        }
    }

    private pathOf = (key: string) => join(this.folder, `${key}.gz`);
}
