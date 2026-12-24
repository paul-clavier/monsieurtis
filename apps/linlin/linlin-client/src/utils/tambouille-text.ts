import { ingredientLabel, unitLabel } from "@/i18n/i18n";
import type { Lang, Messages } from "@/i18n/messages";
import type {
    CookingStep,
    TambouilleListItem,
    TambouilleWithSetupsAndPlan,
} from "@monsieurtis/linlin-interfaces/domain/tambouille.entity";
import { formatDay, formatDuration, sumDurations } from "./format";

interface TambouilleTextOptions {
    tambouille: TambouilleWithSetupsAndPlan;
    /** The cooking steps, in the order the cook chose. */
    steps: CookingStep[];
    t: Messages;
    lang: Lang;
    /** Site origin, to link the public setups. */
    origin: string;
}

const listLines = (
    items: TambouilleListItem[],
    t: Messages,
    lang: Lang,
): string[] =>
    items
        .map((item) => ({
            label: ingredientLabel(item.ingredient, lang),
            amounts: item.amounts
                .map(
                    (amount) =>
                        `${amount.quantity} ${unitLabel(amount.unit, t)}`,
                )
                .join(" + "),
        }))
        .sort((a, b) => a.label.localeCompare(b.label, lang))
        .map(({ label, amounts }) => `- ${amounts} ${label}`);

/**
 * A cook-up as plain text, to paste in a chat: no markdown, emoji headings,
 * one line per item. Public setups get a link (private ones would not open
 * for a friend).
 */
export const tambouilleText = ({
    tambouille,
    steps,
    t,
    lang,
    origin,
}: TambouilleTextOptions): string => {
    const { plan } = tambouille;
    const total = sumDurations(steps.map((step) => step.setup));
    const durations = [
        total.cookingDuration > 0 &&
            `⏱ ${t.tambouille.text.cooking(formatDuration(total.cookingDuration))}`,
        total.heatingDuration > 0 &&
            `🔥 ${t.tambouille.text.heating(formatDuration(total.heatingDuration))}`,
        total.restDuration > 0 &&
            `⏳ ${t.tambouille.text.rest(formatDuration(total.restDuration))}`,
    ].filter(Boolean);

    const sections: string[][] = [
        [
            `🍲 ${tambouille.name}`,
            formatDay(tambouille.date, lang),
            ...(durations.length > 0 ? [durations.join(" · ")] : []),
        ],
    ];
    if (plan.shopping.length > 0) {
        sections.push([
            `🛒 ${t.tambouille.shopping}`,
            ...listLines(plan.shopping, t, lang),
        ]);
    }
    if (plan.pantry.length > 0) {
        sections.push([
            `🧂 ${t.tambouille.pantry}`,
            ...listLines(plan.pantry, t, lang),
        ]);
    }
    if (steps.length > 0) {
        sections.push([
            `👩‍🍳 ${t.tambouille.text.steps}`,
            ...steps.flatMap((step, index) => {
                const batches = step.batches > 1 ? ` ×${step.batches}` : "";
                const line = `${index + 1}. ${step.setup.label}${batches}`;
                return step.setup.isPublic
                    ? [line, `   ${origin}/setups/${step.setup.id}`]
                    : [line];
            }),
        ]);
    }
    return sections.map((lines) => lines.join("\n")).join("\n\n");
};
