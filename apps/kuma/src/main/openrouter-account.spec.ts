import { expect, it } from "vitest";
import { freeModels, otherModels } from "./openrouter-account";

const model = (id: string, change: object = {}) => ({
    id,
    name: `Maker: ${id}  (free)`,
    context_length: 100_000,
    pricing: { prompt: "0", completion: "0" },
    supported_parameters: ["tools", "reasoning"],
    ...change,
});

it("only offers free models that can use tools", () => {
    const models = freeModels(
        [
            model("a/good:free"),
            model("a/paid", { pricing: { prompt: "0.1", completion: "0.1" } }),
            model("a/not-really:free", {
                pricing: { prompt: "0", completion: "0.1" },
            }),
            model("a/no-tools:free", { supported_parameters: ["reasoning"] }),
            model("a/unknown:free", { supported_parameters: null }),
            model("~a/latest:free"),
            model("a/ended:free", { expiration_date: "2026-01-01" }),
        ],
        new Date("2026-12-01"),
    );
    expect(models.map((m) => m.id)).toEqual(["a/good:free", "openrouter/free"]);
    expect(models[0]!.name).toBe("a/good:free (free)");
});

it("has other free models answer for a busy one, and others again after a failure", () => {
    const known = freeModels(
        ["a", "b", "c", "d", "e"].map((id) => model(`${id}/m:free`)),
    );
    expect(otherModels(known, "a/m:free", 0)).toEqual(["b/m:free", "c/m:free"]);
    expect(otherModels(known, "a/m:free", 1)).toEqual(["d/m:free", "e/m:free"]);
    expect(otherModels(known, "openrouter/free", 0)).toEqual([]);
    expect(otherModels([], "a/m:free", 1)).toEqual([]);
});
