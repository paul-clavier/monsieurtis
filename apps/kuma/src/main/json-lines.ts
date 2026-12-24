import type { Readable } from "node:stream";
import { StringDecoder } from "node:string_decoder";

export type JsonLine = Record<string, any> & { type: string };

/** Reads chunks, and calls back with each line that is JSON. */
export const jsonLines = (
    onLine: (line: JsonLine) => void,
): ((chunk: Buffer) => void) => {
    const decoder = new StringDecoder("utf8");
    let buffer = "";
    return (chunk) => {
        // Only "\n" ends a record: `readline` also splits on characters
        // that are legal inside one.
        buffer += decoder.write(chunk);
        const lines = buffer.split("\n");
        buffer = lines.pop()!;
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
