import type { Readable } from "node:stream";
import { StringDecoder } from "node:string_decoder";

export type JsonLine = Record<string, any> & { type: string };

/** Whoever writes it may not be itself any more. */
const MAX_LINE = 200 * 1024 * 1024;

/** Reads chunks, and calls back with each line that is JSON. */
export const jsonLines = (
    onLine: (line: JsonLine) => void,
): ((chunk: Buffer) => void) => {
    const decoder = new StringDecoder("utf8");
    /** A line that isn't whole, in pieces: it may be an image. */
    let kept: string[] = [];
    let size = 0;
    return (chunk) => {
        // Only "\n" ends a record: `readline` also splits on characters
        // that are legal inside one.
        const [first = "", ...rest] = decoder.write(chunk).split("\n");
        kept.push(first);
        size += first.length;
        // What is left of it isn't JSON: it is skipped.
        if (size > MAX_LINE) [kept, size] = [[], 0];
        if (rest.length === 0) return;
        const last = rest.pop()!;
        const lines = [kept.join(""), ...rest];
        kept = [last];
        size = last.length;
        for (const line of lines) {
            if (!line.trim()) continue;
            let message: JsonLine;
            try {
                message = JSON.parse(line) as JsonLine;
            } catch {
                continue;
            }
            onLine(message);
        }
    };
};

export const readJsonLines = (
    stream: Readable,
    onLine: (line: JsonLine) => void,
) => stream.on("data", jsonLines(onLine));
