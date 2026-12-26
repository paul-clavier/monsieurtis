import { createHash } from "node:crypto";

/** Changes with the content, to only write what changed. */
export const checksumOf = (content: unknown): string =>
    createHash("md5").update(JSON.stringify(content)).digest("base64url");
