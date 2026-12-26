import { describe, expect, it } from "vitest";
import { isSamePlayer } from "./player-name";

describe("isSamePlayer", () => {
    it.each([
        ["N Djokovic", "Novak Djokovic", true],
        ["Djokovic N", "Novak Djokovic", true],
        ["Félix Auger-Aliassime", "Felix Auger Aliassime", true],
        ["Alexander Zverev", "Mischa Zverev", false],
        ["Roger Federer", "Rafael Nadal", false],
        ["", "Rafael Nadal", false],
    ])("%j and %j: %s", (a, b, expected) => {
        expect(isSamePlayer(a, b)).toBe(expected);
    });
});
