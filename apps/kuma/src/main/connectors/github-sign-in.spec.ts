import { expect, it } from "vitest";
import { readToken } from "./github-sign-in";

it("reads the token alone, whatever gh says before it", () => {
    expect(readToken("gho_abc123\n")).toBe("gho_abc123");
    expect(
        readToken(
            "! This token will expire on 2026-12-24T08:00:00Z, or may be revoked before that time.\nghu_abc123\n",
        ),
    ).toBe("ghu_abc123");
    expect(() => readToken("(no output)")).toThrow("no token");
});
