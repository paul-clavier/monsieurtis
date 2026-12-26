import { expect, it } from "vitest";
import { PENDING_COOKIE, readPending, writePending } from "./pending-download";

const pending = { arch: "arm64", state: "a-_1", verifier: "b-_2" } as const;

it("finds its cookie among the others", () => {
    const cookie = `${PENDING_COOKIE}=${writePending(pending)}`;
    expect(readPending(`x=1; ${cookie}; y=2`)).toEqual(pending);
});

it("takes nothing else for it", () => {
    for (const cookies of [
        undefined,
        "",
        "x=arm64.a.b",
        `${PENDING_COOKIE}=`,
        `${PENDING_COOKIE}=ppc.a.b`,
        `${PENDING_COOKIE}=arm64..b`,
    ])
        expect(readPending(cookies)).toBeNull();
});
