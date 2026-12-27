import { createHash, randomBytes } from "node:crypto";

/** A pass for the queries of one question. Only its hash is kept. */
export const createToken = (): string => randomBytes(32).toString("base64url");

export const hashToken = (token: string): string =>
    createHash("sha256").update(token).digest("hex");
