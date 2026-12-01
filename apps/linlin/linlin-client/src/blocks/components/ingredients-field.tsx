import type { IngredientWithTags } from "@/api/ingredients";
import { ingredientLabel, unitLabel, useI18n } from "@/i18n/i18n";
import type { Ingredient } from "@monsieurtis/linlin-interfaces/domain/ingredient.entity";
import type { TagCatalog } from "@monsieurtis/linlin-interfaces/domain/tag.entity";
import { INGREDIENT_UNITS } from "@monsieurtis/linlin-interfaces/dto/ingredient.dto";
import type {
    SetupCreateInput,
    SetupIngredientDTO,
} from "@monsieurtis/linlin-interfaces/dto/setup.dto";
import { Button } from "@monsieurtis/ui/components/button";
import {
    Combobox,
    ComboboxContent,
    ComboboxEmpty,
    ComboboxInput,
    ComboboxItem,
    ComboboxList,
} from "@monsieurtis/ui/components/combobox";
import {
    FormControl,
    FormField,
    FormItem,
    FormMessage,
} from "@monsieurtis/ui/components/form";
import { Input } from "@monsieurtis/ui/components/input";
import {
    NativeSelect,
    NativeSelectOption,
} from "@monsieurtis/ui/components/native-select";
import { GripVerticalIcon, PlusIcon, Trash2Icon } from "lucide-react";
import type { KeyboardEvent, Ref } from "react";
import { useEffect, useRef, useState } from "react";
import type { Path } from "react-hook-form";
import { useFieldArray, useFormContext, useWatch } from "react-hook-form";
import { CreateIngredientDialog } from "./create-ingredient-dialog";

type FormPath = Path<SetupCreateInput>;

/** Enter picks the highlighted ingredient; it must not submit the setup. */
const preventSubmitOnEnter = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") event.preventDefault();
};

const EMPTY_ROW: SetupIngredientDTO = {
    ingredientId: "",
    quantity: Number.NaN,
    unit: "g",
};

interface IngredientPickerProps {
    ingredients: Ingredient[];
    value: Ingredient | null;
    onChange: (ingredient: Ingredient | null) => void;
    onCreate: (label: string) => void;
    invalid?: boolean;
    /** Lets the form focus the picker (new row, failed validation). */
    inputRef?: Ref<HTMLInputElement>;
}

const IngredientPicker = ({
    ingredients,
    value,
    onChange,
    onCreate,
    invalid,
    inputRef,
}: IngredientPickerProps) => {
    const { t, lang } = useI18n();
    const nameOf = (ingredient: Ingredient) =>
        ingredientLabel(ingredient, lang);
    // Show the picked ingredient's name, also when it is set from outside
    // (e.g. just created in the dialog) or the language changes.
    const label = value ? nameOf(value) : "";
    const [query, setQuery] = useState(label);
    useEffect(() => {
        if (label) setQuery(label);
    }, [label]);
    const draft = query.trim();
    const canCreate =
        draft !== "" &&
        draft !== label &&
        !ingredients.some((ingredient) =>
            [ingredient.label, ingredient.labelFr].some(
                (name) => name?.toLowerCase() === draft.toLowerCase(),
            ),
        );

    return (
        <Combobox
            autoHighlight
            items={ingredients}
            value={value}
            onValueChange={(next: Ingredient | null, details) => {
                // Base UI clears the selection on Escape: keep it.
                if (details.reason !== "escape-key") onChange(next);
            }}
            inputValue={query}
            onInputValueChange={(next, details) =>
                setQuery(details.reason === "escape-key" ? label : next)
            }
            itemToStringLabel={nameOf}
            isItemEqualToValue={(a: Ingredient, b: Ingredient) => a.id === b.id}
        >
            <ComboboxInput
                ref={inputRef}
                className="w-full"
                placeholder={t.ingredients.placeholder}
                aria-invalid={invalid}
                onKeyDown={preventSubmitOnEnter}
            />
            <ComboboxContent>
                <ComboboxEmpty>{t.ingredients.empty}</ComboboxEmpty>
                <ComboboxList>
                    {(ingredient: Ingredient) => (
                        <ComboboxItem key={ingredient.id} value={ingredient}>
                            {nameOf(ingredient)}
                        </ComboboxItem>
                    )}
                </ComboboxList>
                {canCreate && (
                    <div className="border-t p-1">
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="w-full justify-start"
                            onClick={() => onCreate(draft)}
                        >
                            <PlusIcon />
                            {t.ingredients.create(draft)}
                        </Button>
                    </div>
                )}
            </ComboboxContent>
        </Combobox>
    );
};

interface IngredientsFieldProps {
    /** Form path of the setup this list belongs to; root setup if omitted. */
    path?: string;
    ingredients: IngredientWithTags[];
    tagCatalog: TagCatalog;
}

/** Ingredients of a setup, each with a quantity and a unit. */
export const IngredientsField = ({
    path,
    ingredients,
    tagCatalog,
}: IngredientsFieldProps) => {
    const form = useFormContext<SetupCreateInput>();
    const { t, lang } = useI18n();
    const name = (path ? `${path}.ingredients` : "ingredients") as never;
    const { fields, append, remove, move } = useFieldArray({
        control: form.control,
        name,
    });
    const watched: unknown = useWatch({ control: form.control, name });
    const rows = (watched ?? []) as SetupIngredientDTO[];
    const at = (index: number, key: keyof SetupIngredientDTO) =>
        `${name}.${index}.${key}` as FormPath;

    // Ingredients created here, until the catalog refetch includes them.
    const [created, setCreated] = useState<Ingredient[]>([]);
    const catalog: Ingredient[] = [
        ...ingredients,
        ...created.filter(
            (ingredient) => !ingredients.some((i) => i.id === ingredient.id),
        ),
    ].sort((a, b) =>
        ingredientLabel(a, lang).localeCompare(ingredientLabel(b, lang), lang),
    );
    const byId = new Map(
        catalog.map((ingredient) => [ingredient.id, ingredient]),
    );
    const [creatingFor, setCreatingFor] = useState<{
        index: number;
        label: string;
    } | null>(null);

    // Reordering: drag a row by its grip (mouse or finger), or focus the
    // grip and use ↑/↓. Pointer events rather than HTML5 drag and drop,
    // which touch screens never fire.
    const [dragIndex, setDragIndex] = useState<number | null>(null);
    const grips = useRef(new Map<string, HTMLButtonElement>());
    const moveRow = (from: number, to: number) => {
        if (to < 0 || to >= fields.length || from === to) return;
        const id = fields[from]?.id;
        move(from, to);
        // Keep keyboard focus on the moved row's grip.
        if (id) requestAnimationFrame(() => grips.current.get(id)?.focus());
    };

    /** Fills the row's ingredient, switching to its usual unit if it has one. */
    const pick = (index: number, ingredient: Ingredient | null) => {
        // `setValue`, not `update`: `update` re-keys the row and remounts it.
        const options = { shouldValidate: form.formState.isSubmitted };
        form.setValue(at(index, "ingredientId"), ingredient?.id ?? "", options);
        if (ingredient?.defaultUnit) {
            form.setValue(at(index, "unit"), ingredient.defaultUnit, options);
        }
    };

    return (
        <div className="flex flex-col gap-3">
            {fields.length > 0 && (
                <ul className="flex flex-col gap-2">
                    {fields.map((field, index) => {
                        const ingredientId = rows[index]?.ingredientId ?? "";
                        // Each ingredient once per setup.
                        const available = catalog.filter(
                            (ingredient) =>
                                ingredient.id === ingredientId ||
                                !rows.some(
                                    (row) => row.ingredientId === ingredient.id,
                                ),
                        );
                        return (
                            <li
                                key={field.id}
                                className="ingredient-row"
                                data-row-index={index}
                                data-dragging={dragIndex === index || undefined}
                            >
                                <button
                                    type="button"
                                    className="ingredient-grip"
                                    aria-label={t.ingredients.reorder}
                                    title={t.ingredients.reorder}
                                    ref={(element) => {
                                        if (element) {
                                            grips.current.set(
                                                field.id,
                                                element,
                                            );
                                        } else {
                                            grips.current.delete(field.id);
                                        }
                                    }}
                                    onPointerDown={(event) => {
                                        if (event.button !== 0) return;
                                        event.preventDefault();
                                        event.currentTarget.setPointerCapture(
                                            event.pointerId,
                                        );
                                        setDragIndex(index);
                                    }}
                                    onPointerMove={(event) => {
                                        if (dragIndex === null) return;
                                        const over = document
                                            .elementFromPoint(
                                                event.clientX,
                                                event.clientY,
                                            )
                                            ?.closest<HTMLElement>(
                                                "[data-row-index]",
                                            );
                                        const target = Number(
                                            over?.dataset.rowIndex,
                                        );
                                        if (
                                            over &&
                                            !Number.isNaN(target) &&
                                            target !== dragIndex
                                        ) {
                                            move(dragIndex, target);
                                            setDragIndex(target);
                                        }
                                    }}
                                    onPointerUp={() => setDragIndex(null)}
                                    onPointerCancel={() => setDragIndex(null)}
                                    onKeyDown={(event) => {
                                        if (event.key === "ArrowUp") {
                                            event.preventDefault();
                                            moveRow(index, index - 1);
                                        } else if (event.key === "ArrowDown") {
                                            event.preventDefault();
                                            moveRow(index, index + 1);
                                        }
                                    }}
                                >
                                    <GripVerticalIcon />
                                </button>
                                <FormField
                                    control={form.control}
                                    name={at(index, "ingredientId")}
                                    render={({ field: input, fieldState }) => (
                                        <FormItem className="ingredient-pick">
                                            <IngredientPicker
                                                inputRef={input.ref}
                                                ingredients={available}
                                                value={
                                                    byId.get(ingredientId) ??
                                                    null
                                                }
                                                onChange={(ingredient) =>
                                                    pick(index, ingredient)
                                                }
                                                onCreate={(label) =>
                                                    setCreatingFor({
                                                        index,
                                                        label,
                                                    })
                                                }
                                                invalid={!!fieldState.error}
                                            />
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name={at(index, "quantity")}
                                    render={({ field: input }) => (
                                        <FormItem className="ingredient-qty">
                                            <FormControl>
                                                <Input
                                                    type="number"
                                                    min={0}
                                                    step="any"
                                                    inputMode="decimal"
                                                    placeholder={
                                                        t.ingredients
                                                            .quantityShort
                                                    }
                                                    aria-label={
                                                        t.ingredients.quantity
                                                    }
                                                    name={input.name}
                                                    ref={input.ref}
                                                    onBlur={input.onBlur}
                                                    value={
                                                        Number.isNaN(
                                                            Number(input.value),
                                                        )
                                                            ? ""
                                                            : Number(
                                                                  input.value,
                                                              )
                                                    }
                                                    onChange={(event) =>
                                                        input.onChange(
                                                            event.target
                                                                .valueAsNumber,
                                                        )
                                                    }
                                                />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name={at(index, "unit")}
                                    render={({ field: input }) => (
                                        <FormItem className="ingredient-unit">
                                            <FormControl>
                                                <NativeSelect
                                                    aria-label={
                                                        t.ingredients.unit
                                                    }
                                                    name={input.name}
                                                    ref={input.ref}
                                                    onBlur={input.onBlur}
                                                    value={String(input.value)}
                                                    onChange={(event) =>
                                                        input.onChange(
                                                            event.target.value,
                                                        )
                                                    }
                                                >
                                                    {INGREDIENT_UNITS.map(
                                                        (unit) => (
                                                            <NativeSelectOption
                                                                key={unit}
                                                                value={unit}
                                                            >
                                                                {unitLabel(
                                                                    unit,
                                                                    t,
                                                                )}
                                                            </NativeSelectOption>
                                                        ),
                                                    )}
                                                </NativeSelect>
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="ingredient-remove"
                                    aria-label={t.ingredients.remove}
                                    onClick={() => remove(index)}
                                >
                                    <Trash2Icon />
                                </Button>
                            </li>
                        );
                    })}
                </ul>
            )}
            <FormField
                control={form.control}
                name={name as FormPath}
                render={() => (
                    <FormItem>
                        <FormMessage />
                    </FormItem>
                )}
            />
            <div className="flex flex-wrap gap-2">
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => append({ ...EMPTY_ROW } as never)}
                >
                    <PlusIcon />
                    {t.ingredients.add}
                </Button>
                <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                        setCreatingFor({ index: fields.length, label: "" })
                    }
                >
                    <PlusIcon />
                    {t.ingredients.new}
                </Button>
            </div>
            <CreateIngredientDialog
                open={creatingFor !== null}
                onOpenChange={(open) => !open && setCreatingFor(null)}
                initialLabel={creatingFor?.label ?? ""}
                tagCatalog={tagCatalog}
                onCreated={(ingredient) => {
                    setCreated((list) => [...list, ingredient]);
                    const index = creatingFor?.index ?? fields.length;
                    if (index >= fields.length) {
                        append({
                            ...EMPTY_ROW,
                            ingredientId: ingredient.id,
                            unit: (ingredient.defaultUnit ??
                                EMPTY_ROW.unit) as SetupIngredientDTO["unit"],
                        } as never);
                    } else {
                        pick(index, ingredient);
                    }
                }}
            />
        </div>
    );
};
