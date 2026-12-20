import { MESSAGES } from "@/i18n/messages";
import type {
    CookingStep,
    TambouilleWithSetupsAndPlan,
} from "@monsieurtis/linlin-interfaces/domain/tambouille.entity";
import { describe, expect, it, vi } from "vitest";
import { tambouilleText } from "./tambouille-text";

// The sign-in client reads `window` on import: not needed here.
vi.mock("@/api/auth", () => ({}));

const setup = (label: string, isPublic: boolean, minutes: number[]) => ({
    id: label.toLowerCase(),
    label,
    isPublic,
    cookingDuration: minutes[0] ?? 0,
    heatingDuration: minutes[1] ?? 0,
    restDuration: minutes[2] ?? 0,
});

const step = (
    label: string,
    isPublic: boolean,
    minutes: number[],
    batches = 1,
) => ({ setup: setup(label, isPublic, minutes), batches }) as CookingStep;

const ingredient = (label: string, labelFr: string) => ({
    id: label,
    label,
    labelFr,
});

describe("tambouilleText", () => {
    it("writes the lists and steps as plain text, linking public setups", () => {
        const steps = [
            step("Pâte", true, [20, 0, 120], 2),
            step("Calzone", false, [15, 20]),
        ];
        const tambouille = {
            name: "Dimanche",
            date: "2026-12-20",
            plan: {
                shopping: [
                    {
                        ingredient: ingredient("Flour", "Farine"),
                        amounts: [{ quantity: 1, unit: "kg" }],
                    },
                ],
                pantry: [
                    {
                        ingredient: ingredient("Salt", "Sel"),
                        amounts: [{ quantity: 2, unit: "pinch" }],
                    },
                ],
                cooking: steps,
            },
        } as unknown as TambouilleWithSetupsAndPlan;

        expect(
            tambouilleText({
                tambouille,
                steps,
                t: MESSAGES.fr,
                lang: "fr",
                origin: "https://linlin.test",
            }),
        ).toBe(
            [
                "🍲 Dimanche",
                "dimanche 20 décembre 2026",
                "⏱ 35 min de préparation · 🔥 20 min de cuisson · ⏳ 2 h de repos",
                "",
                "🛒 Liste de courses",
                "- 1 kg Farine",
                "",
                "🧂 Vérifiez que vous avez",
                "- 2 pincée Sel",
                "",
                "👩‍🍳 À préparer",
                "1. Pâte ×2",
                "   https://linlin.test/setups/pâte",
                "2. Calzone",
            ].join("\n"),
        );
    });
});
