import { describe, expect, it } from "vitest";
import { signRequest } from "./api-request";

const ORIGIN = "https://openapi-linlin.test";
const sign = (url: string, token: string | null = "t") =>
    signRequest({ url, headers: {} }, ORIGIN, () => Promise.resolve(token));

describe("signRequest", () => {
    it("signs a call to the API", async () => {
        expect((await sign(`${ORIGIN}/api/tags`)).headers).toEqual({
            Authorization: "Bearer t",
        });
    });

    it.each([
        "https://elsewhere.test/api/tags",
        "https://openapi-linlin.test.evil.test/api/tags",
        `${ORIGIN}/openapi.json`,
    ])("never sends the token to %s", async (url) => {
        expect((await sign(url)).headers).toEqual({});
    });

    it("goes unsigned once signed out", async () => {
        expect((await sign(`${ORIGIN}/api/tags`, null)).headers).toEqual({});
    });
});
