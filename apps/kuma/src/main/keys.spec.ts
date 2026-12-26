import { expect, it } from "vitest";
import { checkKey } from "./keys";
import { modalError } from "./modal";

it("takes a key without the spaces around it", () => {
    expect(checkKey("modal", { id: " ak-1 ", secret: "as-2\n" })).toEqual({
        id: "ak-1",
        secret: "as-2",
    });
    expect(checkKey("openrouter", { id: "x", secret: "sk-or-1" })).toEqual({
        id: "",
        secret: "sk-or-1",
    });
});

it.each([
    ["openrouter", { id: "", secret: "sk-ant-1" }],
    ["gemini", { id: "", secret: "sk-or-0123456789012345678901" }],
    ["gemini", { id: "", secret: "AIza" }],
    ["groq", { id: "", secret: "sk-or-1" }],
    ["modal", { id: "as-2", secret: "ak-1" }],
    ["google", { id: "someone@gmail.com", secret: "x" }],
    ["google", { id: "1.apps.googleusercontent.com", secret: " " }],
] as const)("refuses what isn't a key of %s", (name, key) => {
    expect(() => checkKey(name, key)).toThrow();
});

it("says what to do when Modal refuses", () => {
    expect(modalError("Token missing. Could not authenticate", false)).toMatch(
        /Add your Modal token/,
    );
    for (const said of ["Token validation failed", "Error: Token not found"])
        expect(modalError(said, true)).toMatch(/replace it/);
    expect(modalError("a\nImage build failed", true)).toBe(
        "Image build failed",
    );
});
