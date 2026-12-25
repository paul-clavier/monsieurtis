import { expect, it } from "vitest";
import { jsonLines } from "./json-lines";

it("puts lines together from any pieces", () => {
    const seen: unknown[] = [];
    const put = jsonLines((line) => seen.push(line));
    const text = Buffer.from('{"type":"é\u2028"}\nnoise\n\n{"type":"b"}\n{"ty');
    for (const byte of text) put(Buffer.from([byte]));
    put(Buffer.from('pe":"c"}\n{"type":"d"}\n'));
    expect(seen).toEqual(["é\u2028", "b", "c", "d"].map((type) => ({ type })));
});
