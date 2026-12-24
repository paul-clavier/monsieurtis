import { generateKeyPairSync, sign } from "node:crypto";
import { expect, it } from "vitest";
import { checkIdToken, planModels, planRequest } from "./chatgpt-account";

const { privateKey, publicKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
});
const keys = [{ ...publicKey.export({ format: "jwk" }), kid: "k" }];
const expected = { issuer: "https://openai", audience: "client", nonce: "n" };
const now = Date.now();
const good = {
    iss: expected.issuer,
    aud: ["client"],
    nonce: "n",
    exp: now / 1000 + 60,
};
const token = (claims: object, head: object = { alg: "RS256", kid: "k" }) => {
    const text = [head, claims]
        .map((part) => Buffer.from(JSON.stringify(part)).toString("base64url"))
        .join(".");
    return `${text}.${sign("RSA-SHA256", Buffer.from(text), privateKey).toString("base64url")}`;
};

it("only takes an ID token signed for this sign-in", () => {
    const check = (value: string) => () =>
        checkIdToken(value, keys, expected, now);
    expect(check(token(good))).not.toThrow();
    for (const change of [
        { iss: "https://other" },
        { aud: "other" },
        { nonce: "other" },
        { exp: now / 1000 - 120 },
    ])
        expect(check(token({ ...good, ...change }))).toThrow("not for this");
    const [head, , signature] = token(good).split(".");
    const forged = Buffer.from(JSON.stringify({ ...good, sub: "x" }));
    expect(
        check(`${head}.${forged.toString("base64url")}.${signature}`),
    ).toThrow("signature");
    expect(check(token(good, { alg: "none", kid: "k" }))).toThrow("signature");
    expect(check(token(good, { alg: "RS256", kid: "z" }))).toThrow("signature");
});

it("lists the models the account shows, in its order", () => {
    const models = planModels([
        { slug: "gpt-6.2-sol", display_name: "Sol", visibility: "list" },
        { slug: "gpt-hidden", visibility: "hide" },
        { slug: "gpt-new", visibility: "list" },
    ]);
    expect(models.map((m) => [m.id, m.name])).toEqual([
        ["gpt-6.2-sol", "Sol"],
        ["gpt-new", "gpt-new"],
    ]);
    expect(models[0]!.contextWindow).toBeGreaterThan(models[1]!.contextWindow);
});

it("sends a plan only what it takes", () => {
    expect(
        planRequest({
            model: "m",
            input: [{ role: "system", content: "a" }, { role: "user" }],
            max_output_tokens: 5,
            temperature: 1,
            store: true,
        }),
    ).toEqual({
        model: "m",
        input: [{ role: "developer", content: "a" }, { role: "user" }],
        store: false,
        stream: true,
    });
});
