import { useChecklist } from "@/hooks/use-checklist";
import { ingredientLabel, unitLabel, useI18n } from "@/i18n/i18n";
import type { TambouilleListItem } from "@monsieurtis/linlin-interfaces/domain/tambouille.entity";
import { Checkbox } from "@monsieurtis/ui/components/checkbox";

interface ShoppingListProps {
    tambouilleId: string;
    title: string;
    hint?: string;
    items: TambouilleListItem[];
    empty?: string;
}

/** Ingredients to tick off, sorted by name in the site's language. */
export const ShoppingList = ({
    tambouilleId,
    title,
    hint,
    items,
    empty,
}: ShoppingListProps) => {
    const { t, lang } = useI18n();
    const { checked, toggle } = useChecklist(
        `linlin.tambouille.${tambouilleId}.shopping`,
    );
    const sorted = items
        .map((item) => ({
            ...item,
            label: ingredientLabel(item.ingredient, lang),
        }))
        .sort((a, b) => a.label.localeCompare(b.label, lang));

    if (sorted.length === 0 && !empty) return null;

    return (
        <section>
            <h2 className="form-section-title">{title}</h2>
            {hint && (
                <p className="-mt-2 mb-3 text-xs text-muted-foreground">
                    {hint}
                </p>
            )}
            {sorted.length === 0 ? (
                <p className="text-sm text-muted-foreground">{empty}</p>
            ) : (
                <ul className="checklist">
                    {sorted.map((item) => {
                        const id = item.ingredient.id;
                        return (
                            <li key={id}>
                                <label
                                    data-checked={checked.has(id) || undefined}
                                >
                                    <Checkbox
                                        checked={checked.has(id)}
                                        onCheckedChange={(on) =>
                                            toggle(id, on === true)
                                        }
                                    />
                                    <span>{item.label}</span>
                                    <span className="leader" />
                                    <span className="text-muted-foreground tabular-nums">
                                        {item.amounts
                                            .map(
                                                (amount) =>
                                                    `${amount.quantity} ${unitLabel(amount.unit, t)}`,
                                            )
                                            .join(" + ")}
                                    </span>
                                </label>
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
};
