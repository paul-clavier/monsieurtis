/**
 * The key that this computer's secrets are encrypted with, in the user's login
 * keychain. It is kept and read by macOS's own `security`: the keychain knows
 * that program, so it doesn't ask for a password again when a new version of
 * Kuma, which isn't signed by Apple, reads it. A session's terminal can use
 * neither that program nor the keychain: see `sandbox.ts`.
 */
import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { homedir } from "node:os";
import { join } from "node:path";
import { createCipher } from "./cipher";
import type { Cipher } from "./store";

const SECURITY = "/usr/bin/security";
const SERVICE = "Kuma secrets";
/** What `security` ends with when there is no such item. */
const NOT_FOUND = 44;
/** Starts what is encrypted with this key, and not by Electron. */
const MARK = Buffer.from("k1:");

/** Another data folder, for development, has a key of its own. */
const accountOf = (root: string) =>
    root === join(homedir(), ".kuma")
        ? "kuma"
        : `kuma-${createHash("sha256").update(root).digest("hex").slice(0, 12)}`;

/** `keychain`: a file, instead of the user's own. */
export const keychainKey = (root: string, keychain?: string): Buffer => {
    const account = accountOf(root);
    const where = keychain ? [keychain] : [];
    const read = () => {
        const found = execFileSync(
            SECURITY,
            [
                "find-generic-password",
                "-a",
                account,
                "-s",
                SERVICE,
                "-w",
                ...where,
            ],
            { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
        );
        return Buffer.from(found.trim(), "base64");
    };
    try {
        return read();
    } catch (error) {
        // Locked or refused: a new key would lose what the other one opens.
        if ((error as { status?: number }).status !== NOT_FOUND)
            throw new Error("Kuma can't read its key in your keychain");
    }
    const key = randomBytes(32).toString("base64");
    // Not in the arguments, that any program can list.
    execFileSync(SECURITY, ["-i"], {
        input: `add-generic-password -a "${account}" -s "${SERVICE}" -w "${key}" ${where.map((w) => `"${w}"`).join("")}\n`,
        stdio: ["pipe", "ignore", "ignore"],
    });
    // It answers 0 even when it couldn't.
    return read();
};

/** Reads what `earlier` encrypted too, before Kuma had a key of its own. */
export const keychainCipher = (
    key: () => Buffer,
    earlier: Pick<Cipher, "decrypt">,
): Cipher & { isCurrent: (data: Buffer) => boolean } => {
    let cipher: Cipher | null = null;
    const own = () => (cipher ??= createCipher(key()));
    const isCurrent = (data: Buffer) =>
        data.subarray(0, MARK.length).equals(MARK);
    return {
        isCurrent,
        encrypt: (text) => Buffer.concat([MARK, own().encrypt(text)]),
        decrypt: (data) =>
            isCurrent(data)
                ? own().decrypt(data.subarray(MARK.length))
                : earlier.decrypt(data),
    };
};
