import { inflateRawSync } from "node:zlib";

/** The JSON files of an archive, by path. Each is read when it is asked for. */
export const openZip = (zip: Buffer): Map<string, () => unknown> => {
    const end = zip.lastIndexOf(Buffer.from("PK\x05\x06", "latin1"));
    const files = new Map<string, () => unknown>();
    for (
        let p = zip.readUInt32LE(end + 16);
        zip.readUInt32LE(p) === 0x02014b50;
    ) {
        const nameSize = zip.readUInt16LE(p + 28);
        const size = zip.readUInt32LE(p + 20);
        const at = zip.readUInt32LE(p + 42);
        files.set(zip.toString("utf8", p + 46, p + 46 + nameSize), () => {
            const skip =
                at + 30 + zip.readUInt16LE(at + 26) + zip.readUInt16LE(at + 28);
            return JSON.parse(
                inflateRawSync(zip.subarray(skip, skip + size)).toString(
                    "utf8",
                ),
            );
        });
        p +=
            46 + nameSize + zip.readUInt16LE(p + 30) + zip.readUInt16LE(p + 32);
    }
    return files;
};
