import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

/** Milestones on stderr: a source that hangs can then be told from a slow one. */
export const log = (...message: unknown[]): void => console.error(...message);

export const CACHE = ".cache";
const DAY = 86_400_000;

const wait = (seconds: number) =>
    new Promise((resolve) => setTimeout(resolve, seconds * 1000));

/** Null for what doesn't exist. */
export const get = async (
    url: string,
    { timeout = 30, retries = 4 } = {},
): Promise<Buffer | null> => {
    for (let attempt = 0; ; attempt++) {
        try {
            const response = await fetch(url, {
                signal: AbortSignal.timeout(timeout * 1000),
            });
            if (response.status === 404) return null;
            if (response.ok) return Buffer.from(await response.arrayBuffer());
            if (response.status !== 429 && response.status < 500)
                throw new Error(`${response.status} ${url}`, {
                    cause: "final",
                });
            if (attempt >= retries)
                throw new Error(`${response.status} ${url}`);
            await wait(
                Number(response.headers.get("retry-after")) ||
                    10 * (attempt + 1),
            );
        } catch (error) {
            // The server also closes connections that it had kept open.
            if (attempt >= retries || (error as Error).cause === "final")
                throw error;
            await wait(attempt + 1);
        }
    }
};

/** Kept on disk: for ever, or for the days that `days` says. */
export const cached = async (
    name: string,
    fetchIt: () => Promise<Buffer | null>,
    days = Infinity,
): Promise<Buffer | null> => {
    const path = `${CACHE}/${name}`;
    const age = await stat(path).then(
        (file) => Date.now() - file.mtimeMs,
        () => Infinity,
    );
    if (age < days * DAY) {
        const data = await readFile(path);
        return data.length ? data : null;
    }
    const data = await fetchIt();
    await mkdir(dirname(path), { recursive: true });
    // Whole or not at all, if the import is stopped.
    await writeFile(`${path}.part`, data ?? "");
    await rename(`${path}.part`, path);
    return data;
};

/** Runs over the items, a few at a time. */
export const pool = async <T, TResult>(
    items: T[],
    size: number,
    run: (item: T, index: number) => Promise<TResult>,
): Promise<TResult[]> => {
    const results = new Array<TResult>(items.length);
    let next = 0;
    await Promise.all(
        Array.from({ length: size }, async () => {
            while (next < items.length) {
                const index = next++;
                results[index] = await run(items[index]!, index);
            }
        }),
    );
    return results;
};
