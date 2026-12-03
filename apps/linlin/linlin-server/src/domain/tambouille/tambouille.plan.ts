import type {
    Setup,
    SetupIngredientWithIngredient,
    SetupRelations,
} from "@monsieurtis/linlin-interfaces/domain/setup.entity";
import type {
    CookingStep,
    IngredientAmount,
    TambouilleListItem,
    TambouillePlan,
} from "@monsieurtis/linlin-interfaces/domain/tambouille.entity";

export type PlanSetup = Setup &
    Pick<SetupRelations, "ingredients" | "subSetups" | "blocks">;

/**
 * Units used for things you keep in the cupboard (spices, salt, oil…): an
 * ingredient only ever measured in these goes to the "check you have" list.
 */
const PANTRY_UNITS = new Set(["tsp", "tbsp", "pinch"]);

/** Units that convert into each other, as a factor of their family's base. */
const CONVERSIONS: Record<string, { base: string; factor: number }> = {
    g: { base: "g", factor: 1 },
    kg: { base: "g", factor: 1000 },
    ml: { base: "ml", factor: 1 },
    cl: { base: "ml", factor: 10 },
    l: { base: "ml", factor: 1000 },
};

/** Bigger unit to show a base quantity in, once it reaches 1000. */
const UPSCALE: Record<string, string> = { g: "kg", ml: "l" };

const round = (value: number): number => Math.round(value * 100) / 100;

/**
 * Adds up one ingredient's quantities. Units of a same family (g/kg,
 * ml/cl/l) are merged only when they are mixed; a single unit is kept as is.
 */
const sumAmounts = (byUnit: Map<string, number>): IngredientAmount[] => {
    const families = new Map<string, Map<string, number>>();
    for (const [unit, quantity] of byUnit) {
        const family = CONVERSIONS[unit]?.base ?? unit;
        const units = families.get(family) ?? new Map<string, number>();
        units.set(unit, quantity);
        families.set(family, units);
    }
    return [...families.entries()].map(([family, units]) => {
        const entries = [...units];
        const [only] = entries;
        if (entries.length === 1 && only) {
            return { quantity: round(only[1]), unit: only[0] };
        }
        const base = entries.reduce(
            (sum, [unit, quantity]) =>
                sum + quantity * (CONVERSIONS[unit]?.factor ?? 1),
            0,
        );
        const bigger = UPSCALE[family];
        return bigger && base >= 1000
            ? { quantity: round(base / 1000), unit: bigger }
            : { quantity: round(base), unit: family };
    });
};

/** The setup alone, without the relations loaded to plan with. */
const toSetup = (setup: PlanSetup): Setup => {
    const copy: Partial<PlanSetup> = { ...setup };
    delete copy.ingredients;
    delete copy.subSetups;
    delete copy.blocks;
    return copy as Setup;
};

const isPantry = (item: TambouilleListItem): boolean =>
    item.amounts.every((amount) => PANTRY_UNITS.has(amount.unit));

/**
 * Turns picked setups into what to buy and what to cook.
 *
 * Sub-setups are pulled in at any depth. A sub-setup used by several setups
 * of the cook-up is made once per use (`batches`), and its ingredients count
 * that many times. Setups missing from `setups` (unreadable) are skipped.
 *
 * @param pickedIds the setups picked, in order
 * @param setups every picked setup and its descendants, with ingredients and
 * sub-setups loaded
 */
export const buildTambouillePlan = (
    pickedIds: string[],
    setups: PlanSetup[],
): TambouillePlan => {
    const byId = new Map(setups.map((setup) => [setup.id, setup]));
    const picked = new Set(pickedIds);
    const childrenOf = (setup: PlanSetup) =>
        setup.subSetups.filter((child) => byId.has(child.id));

    // How many times each setup is needed, and by which setups.
    const batches = new Map<string, number>();
    const parents = new Map<string, Set<string>>();
    const count = (id: string, times: number) => {
        const setup = byId.get(id);
        if (!setup) return;
        batches.set(id, (batches.get(id) ?? 0) + times);
        for (const child of childrenOf(setup)) {
            const users = parents.get(child.id) ?? new Set<string>();
            users.add(id);
            parents.set(child.id, users);
            count(child.id, times);
        }
    };
    for (const id of picked) count(id, 1);

    // Sub-setups first: depth-first, each setup after its children.
    const order: string[] = [];
    const placed = new Set<string>();
    const place = (id: string) => {
        const setup = byId.get(id);
        if (!setup || placed.has(id)) return;
        placed.add(id);
        for (const child of childrenOf(setup)) place(child.id);
        order.push(id);
    };
    for (const id of picked) place(id);

    const cooking = order.map((id): CookingStep => {
        const setup = byId.get(id)!;
        const times = batches.get(id) ?? 1;
        return {
            setup: toSetup(setup),
            batches: times,
            ingredients: setup.ingredients.map((item) => ({
                ...item,
                quantity: round(item.quantity * times),
            })),
            textBlocks: setup.blocks.filter((block) => block.kind === "text"),
            subSetups: childrenOf(setup).map((child) =>
                toSetup(byId.get(child.id)!),
            ),
            usedIn: [...(parents.get(id) ?? [])].map((parentId) =>
                toSetup(byId.get(parentId)!),
            ),
            picked: picked.has(id),
        };
    });

    const totals = new Map<
        string,
        { item: SetupIngredientWithIngredient; byUnit: Map<string, number> }
    >();
    for (const step of cooking) {
        for (const item of step.ingredients) {
            const total = totals.get(item.ingredientId) ?? {
                item,
                byUnit: new Map<string, number>(),
            };
            total.byUnit.set(
                item.unit,
                (total.byUnit.get(item.unit) ?? 0) + item.quantity,
            );
            totals.set(item.ingredientId, total);
        }
    }
    const items = [...totals.values()].map(
        ({ item, byUnit }): TambouilleListItem => ({
            ingredient: item.ingredient,
            amounts: sumAmounts(byUnit),
        }),
    );

    return {
        shopping: items.filter((item) => !isPantry(item)),
        pantry: items.filter(isPantry),
        cooking,
    };
};
