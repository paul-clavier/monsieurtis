import { describe, expect, it } from "vitest";
import { parseServerToken } from "./kuma-server.entity";

const SECRET = "abcdefghijklmnopqrstuvwxyz012345";
const token = (text: string) => Buffer.from(text).toString("base64url");

describe("parseServerToken", () => {
    it("reads the token Kuma writes", () => {
        // The same one as in Kuma's own test.
        expect(
            parseServerToken(
                "YW5uLS1rdW1hLWt1bWEtd2ViLmFiY2RlZmdoaWprbG1ub3BxcnN0dXZ3eHl6MDEyMzQ1",
            ),
        ).toEqual({ name: "ann--kuma-kuma-web", secret: SECRET });
    });

    it.each([
        ["another app of Modal", `ann--shop-web.${SECRET}`],
        ["another site", `evil.test/ann--kuma-web.${SECRET}`],
        ["a port or a login", `a@b:80--kuma-web.${SECRET}`],
        ["a path in the secret", "ann--kuma-web.../../api/listSessions"],
        ["a line break", `ann--kuma-web.${SECRET}\n`],
        ["no secret", "ann--kuma-kuma-web-and-more"],
        ["a name that is too long", `${"a".repeat(60)}--kuma-web.${SECRET}`],
    ])("refuses %s", (_, text) =>
        expect(parseServerToken(token(text))).toBeNull(),
    );

    it("refuses what isn't a token", () => {
        expect(parseServerToken("")).toBeNull();
        expect(parseServerToken("../../etc/passwd-and-the-rest")).toBeNull();
    });
});
