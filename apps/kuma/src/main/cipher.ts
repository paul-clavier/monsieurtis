import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import type { Cipher } from "./store";

/** AES-256-GCM, with a key that is kept apart from the data. */
export const createCipher = (key: Buffer): Cipher => {
    if (key.length !== 32) throw new Error("The data key isn't 32 bytes");
    return {
        encrypt: (text) => {
            const iv = randomBytes(12);
            const cipher = createCipheriv("aes-256-gcm", key, iv);
            const data = Buffer.concat([
                cipher.update(text, "utf8"),
                cipher.final(),
            ]);
            return Buffer.concat([iv, cipher.getAuthTag(), data]);
        },
        decrypt: (data) => {
            const decipher = createDecipheriv(
                "aes-256-gcm",
                key,
                data.subarray(0, 12),
            );
            decipher.setAuthTag(data.subarray(12, 28));
            return Buffer.concat([
                decipher.update(data.subarray(28)),
                decipher.final(),
            ]).toString("utf8");
        },
    };
};
