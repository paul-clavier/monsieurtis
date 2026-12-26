import { expect, it } from "vitest";
import type { SessionDetails } from "./session-copy";
import {
    fromRecoveryKey,
    newKey,
    packDetails,
    packPart,
    toRecoveryKey,
    unpackDetails,
    unpackPart,
} from "./session-copy";

const id = "0b9d3a7e-1111-4222-8333-444455556666";
const details: SessionDetails = {
    kind: "session",
    title: "Été",
    folder: null,
    profileId: "default",
    favorite: false,
    model: null,
    mentions: [],
    createdAt: 1,
    updatedAt: 2,
    file: `x_${id}.jsonl`,
};
const lines = Buffer.from(
    '{"type":"session"}\n{"text":"secret"}\n'.repeat(200),
);
const part = { restart: false, more: true, lines };

it("gives back what it packed, smaller and unreadable", () => {
    const key = newKey();
    const sealed = packPart(key, id, 7, part);
    expect(unpackPart(key, id, 7, sealed)).toEqual(part);
    expect(sealed.length).toBeLessThan(lines.length / 4);
    expect(sealed.includes("secret")).toBe(false);
    expect(unpackDetails(key, id, packDetails(key, id, details))).toEqual(
        details,
    );
});

it("refuses another key, session or place, or a changed part", () => {
    const key = newKey();
    const sealed = packPart(key, id, 7, part);
    expect(() => unpackPart(newKey(), id, 7, sealed)).toThrow();
    expect(() => unpackPart(key, "another", 7, sealed)).toThrow();
    expect(() => unpackPart(key, id, 8, sealed)).toThrow();
    sealed[40]! ^= 1;
    expect(() => unpackPart(key, id, 7, sealed)).toThrow();
});

it("refuses a file that would be written elsewhere", () => {
    const key = newKey();
    for (const file of [`../${id}.jsonl`, "other.jsonl", `${id}.sh`])
        expect(() =>
            unpackDetails(key, id, packDetails(key, id, { ...details, file })),
        ).toThrow("wrong name");
});

it("reads a recovery key as the user wrote it", () => {
    const key = newKey();
    const text = toRecoveryKey(key);
    expect(fromRecoveryKey(` ${text.toLowerCase()}\n`)).toEqual(key);
    expect(() => fromRecoveryKey(text.slice(0, -1))).toThrow("copy it again");
    const typo = (text.startsWith("0") ? "1" : "0") + text.slice(1);
    expect(() => fromRecoveryKey(typo)).toThrow("copy it again");
});
