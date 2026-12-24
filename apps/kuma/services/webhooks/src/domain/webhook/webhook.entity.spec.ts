import { describe, expect, it } from "vitest";
import { parseWebhookToken } from "./webhook.entity";

const SECRET = "abcdefghijklmnopqrstuvwxyz012345";
const token = (text: string) => Buffer.from(text).toString("base64url");

describe("parseWebhookToken", () => {
    it("reads the token Kuma writes", () => {
        // The same one as in Kuma's own test.
        expect(
            parseWebhookToken(
                "YW5uLS1rdW1hLWt1bWEtd2ViLmFiY2RlZmdoaWprbG1ub3BxcnN0dXZ3eHl6MDEyMzQ1",
            ),
        ).toEqual({ server: "ann--kuma-kuma-web", secret: SECRET });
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
        expect(parseWebhookToken(token(text))).toBeNull(),
    );

    it("refuses what isn't a token", () => {
        expect(parseWebhookToken("")).toBeNull();
        expect(parseWebhookToken("../../etc/passwd-and-the-rest")).toBeNull();
    });
});
