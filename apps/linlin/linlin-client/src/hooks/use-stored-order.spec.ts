import { describe, expect, it } from "vitest";
import { applyOrder } from "./use-stored-order";

describe("applyOrder", () => {
    it("keeps the default order when nothing is remembered", () => {
        expect(applyOrder(["a", "b", "c"], [])).toEqual(["a", "b", "c"]);
    });

    it("follows the remembered order", () => {
        expect(applyOrder(["a", "b", "c"], ["c", "a", "b"])).toEqual([
            "c",
            "a",
            "b",
        ]);
    });

    it("puts new ids last and drops forgotten ones", () => {
        expect(applyOrder(["a", "b", "d"], ["b", "x", "a"])).toEqual([
            "b",
            "a",
            "d",
        ]);
    });
});
