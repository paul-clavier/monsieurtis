import { randomBytes } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { keychainCipher } from "./keychain";
import { Store } from "./store";

const earlier = {
    encrypt: (text: string) => Buffer.from(`v10${text}`),
    decrypt: (data: Buffer) => data.toString().slice(3),
};

it("reads what Electron encrypted, then encrypts it with its own key", () => {
    const file = join(mkdtempSync(join(tmpdir(), "kuma-")), "kuma.db");
    const before = new Store(file, earlier);
    before.setSecret("modal:token", "as-secret");
    before.close();

    const key = randomBytes(32);
    const cipher = keychainCipher(() => key, earlier);
    const store = new Store(file, cipher);
    expect(store.secret("modal:token")).toBe("as-secret");
    store.renewSecrets(cipher.isCurrent);
    store.close();

    const refuses = {
        decrypt: () => {
            throw new Error("Not asked again");
        },
    };
    const after = new Store(
        file,
        keychainCipher(() => key, refuses),
    );
    expect(after.secret("modal:token")).toBe("as-secret");
});
