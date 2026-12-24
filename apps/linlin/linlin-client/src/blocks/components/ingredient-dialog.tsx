import { ApiError } from "@/api/http";
import {
    useCreateIngredient,
    useUpdateIngredient,
} from "@/hooks/use-catalog-mutations";
import {
    apiErrorMessage,
    ingredientLabel,
    unitLabel,
    useI18n,
    useLocalizedResolver,
} from "@/i18n/i18n";
import { slugify } from "@/utils/format";
import { zodResolver } from "@hookform/resolvers/zod";
import type { Ingredient } from "@monsieurtis/linlin-interfaces/domain/ingredient.entity";
import type {
    Tag,
    TagCatalog,
} from "@monsieurtis/linlin-interfaces/domain/tag.entity";
import type {
    IngredientCreateDTO,
    IngredientCreateInput,
    IngredientUnitDTO,
} from "@monsieurtis/linlin-interfaces/dto/ingredient.dto";
import {
    INGREDIENT_UNITS,
    IngredientCreate,
} from "@monsieurtis/linlin-interfaces/dto/ingredient.dto";
import { Button } from "@monsieurtis/ui/components/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@monsieurtis/ui/components/dialog";
import {
    Form,
    FormControl,
    FormDescription,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
} from "@monsieurtis/ui/components/form";
import { Input } from "@monsieurtis/ui/components/input";
import {
    NativeSelect,
    NativeSelectOption,
} from "@monsieurtis/ui/components/native-select";
import { Loader2Icon, Trash2Icon } from "lucide-react";
import { useEffect, useState } from "react";
import type { Resolver } from "react-hook-form";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { TagMultiSelect } from "./tag-multi-select";

interface IngredientDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** The ingredient to edit; creates a new one when absent. */
    ingredient?: Ingredient & { tags: Tag[] };
    /** Pre-fills the name of a new one, typically what was typed in the picker. */
    initialLabel?: string;
    /** Tags the ingredient can be filed under. */
    tagCatalog: TagCatalog;
    onSaved?: (ingredient: Ingredient) => void;
    /** Shows a delete button (edit mode). */
    onDelete?: () => void;
}

type NameField = "label" | "labelFr";

/**
 * Creates or edits an ingredient. The required name follows the site's language; the other one is optional.
 * In French, an empty English name (`label`, required by the API) falls back
 * to the French one.
 */
export const IngredientDialog = ({
    open,
    onOpenChange,
    ingredient,
    initialLabel = "",
    tagCatalog,
    onSaved,
    onDelete,
}: IngredientDialogProps) => {
    const { t, lang } = useI18n();
    const primary: NameField = lang === "fr" ? "labelFr" : "label";
    const secondary: NameField = lang === "fr" ? "label" : "labelFr";
    const [slugTouched, setSlugTouched] = useState(false);
    const createIngredient = useCreateIngredient();
    const updateIngredient = useUpdateIngredient();
    const pending = createIngredient.isPending || updateIngredient.isPending;

    const defaultsFor = (name: string): IngredientCreateInput =>
        ingredient
            ? {
                  label: ingredient.label,
                  labelFr: ingredient.labelFr,
                  name: ingredient.name,
                  defaultUnit:
                      ingredient.defaultUnit as IngredientUnitDTO | null,
                  tagNames: ingredient.tags.map((tag) => tag.name),
              }
            : {
                  label: "",
                  labelFr: null,
                  [primary]: name,
                  name: slugify(name),
                  defaultUnit: null,
                  tagNames: [],
              };

    const validate = useLocalizedResolver(zodResolver(IngredientCreate));
    const resolver: Resolver<
        IngredientCreateInput,
        unknown,
        IngredientCreateDTO
    > = (values, context, options) =>
        validate(
            {
                ...values,
                label: values.label.trim() || (values.labelFr ?? ""),
            },
            context,
            options,
        );

    const form = useForm<IngredientCreateInput, unknown, IngredientCreateDTO>({
        resolver,
        defaultValues: defaultsFor(initialLabel),
    });

    useEffect(() => {
        if (open) {
            form.reset(defaultsFor(initialLabel));
            // An existing slug stays put when the name is edited.
            setSlugTouched(ingredient !== undefined);
        }
        // `defaultsFor` only depends on the language, already in `primary`.
    }, [open, initialLabel, ingredient, form, primary]);

    const submit = form.handleSubmit((data) => {
        const onSuccess = ({ id }: { id: string }) => {
            const saved: Ingredient = {
                id,
                name: data.name,
                label: data.label,
                labelFr: data.labelFr,
                defaultUnit: data.defaultUnit,
            };
            const label = ingredientLabel(saved, lang);
            toast.success(
                ingredient
                    ? t.ingredientDialog.saved(label)
                    : t.ingredientDialog.created(label),
            );
            onSaved?.(saved);
            onOpenChange(false);
        };
        const onError = (error: Error) => {
            if (error instanceof ApiError && error.status === 409) {
                form.setError("name", {
                    message: apiErrorMessage(error, t),
                });
            } else {
                toast.error(apiErrorMessage(error, t));
            }
        };
        if (ingredient) {
            updateIngredient.mutate(
                { id: ingredient.id, data },
                { onSuccess, onError },
            );
        } else {
            createIngredient.mutate(data, { onSuccess, onError });
        }
    });

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>
                        {ingredient
                            ? t.ingredientDialog.editTitle(
                                  ingredientLabel(ingredient, lang),
                              )
                            : t.ingredientDialog.title}
                    </DialogTitle>
                    <DialogDescription>
                        {t.ingredientDialog.description}
                    </DialogDescription>
                </DialogHeader>
                <Form {...form}>
                    <form
                        className="flex flex-col gap-5"
                        noValidate
                        // Rendered in a portal but still inside the setup
                        // form's React tree: keep the submit from bubbling.
                        onSubmit={(event) => {
                            event.stopPropagation();
                            void submit(event);
                        }}
                    >
                        <FormField
                            control={form.control}
                            name={primary}
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>
                                        {t.ingredientDialog.name}
                                    </FormLabel>
                                    <FormControl>
                                        <Input
                                            name={field.name}
                                            ref={field.ref}
                                            onBlur={field.onBlur}
                                            value={field.value ?? ""}
                                            placeholder={
                                                t.ingredientDialog
                                                    .namePlaceholder
                                            }
                                            autoFocus
                                            onChange={(event) => {
                                                field.onChange(
                                                    event.target.value,
                                                );
                                                if (!slugTouched) {
                                                    form.setValue(
                                                        "name",
                                                        slugify(
                                                            event.target.value,
                                                        ),
                                                        {
                                                            shouldValidate:
                                                                form.formState
                                                                    .isSubmitted,
                                                        },
                                                    );
                                                }
                                            }}
                                        />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        {primary === "labelFr" && (
                            // The required `label` is checked after the
                            // fallback: its error belongs to this field.
                            <FormField
                                control={form.control}
                                name="label"
                                render={() => (
                                    <FormItem className="-mt-4">
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                        )}
                        <FormField
                            control={form.control}
                            name={secondary}
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>
                                        {t.ingredientDialog.otherName}
                                    </FormLabel>
                                    <FormControl>
                                        <Input
                                            name={field.name}
                                            ref={field.ref}
                                            onBlur={field.onBlur}
                                            value={field.value ?? ""}
                                            onChange={(event) =>
                                                field.onChange(
                                                    event.target.value,
                                                )
                                            }
                                        />
                                    </FormControl>
                                    <FormDescription>
                                        {t.ingredientDialog.otherNameHelp}
                                    </FormDescription>
                                    {secondary === "labelFr" && <FormMessage />}
                                </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="name"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>
                                        {t.ingredientDialog.slug}
                                    </FormLabel>
                                    <FormControl>
                                        <Input
                                            {...field}
                                            className="font-mono"
                                            placeholder="yuzu"
                                            onChange={(event) => {
                                                setSlugTouched(true);
                                                field.onChange(event);
                                            }}
                                        />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="defaultUnit"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>
                                        {t.ingredientDialog.unit}
                                    </FormLabel>
                                    <FormControl>
                                        <NativeSelect
                                            name={field.name}
                                            ref={field.ref}
                                            onBlur={field.onBlur}
                                            value={field.value ?? ""}
                                            onChange={(event) =>
                                                field.onChange(
                                                    event.target.value === ""
                                                        ? null
                                                        : event.target.value,
                                                )
                                            }
                                        >
                                            <NativeSelectOption value="">
                                                —
                                            </NativeSelectOption>
                                            {INGREDIENT_UNITS.map((unit) => (
                                                <NativeSelectOption
                                                    key={unit}
                                                    value={unit}
                                                >
                                                    {unitLabel(unit, t)}
                                                </NativeSelectOption>
                                            ))}
                                        </NativeSelect>
                                    </FormControl>
                                    <FormDescription>
                                        {t.ingredientDialog.unitHelp}
                                    </FormDescription>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="tagNames"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>
                                        {t.ingredientDialog.tags}
                                    </FormLabel>
                                    <FormControl>
                                        <TagMultiSelect
                                            value={field.value ?? []}
                                            onChange={field.onChange}
                                            catalog={tagCatalog}
                                            placeholder={
                                                t.ingredientDialog
                                                    .tagsPlaceholder
                                            }
                                            creatable={false}
                                        />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <DialogFooter>
                            {onDelete && (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    className="mr-auto text-destructive"
                                    onClick={onDelete}
                                >
                                    <Trash2Icon />
                                    {t.ingredientDialog.delete}
                                </Button>
                            )}
                            <Button
                                type="button"
                                variant="ghost"
                                onClick={() => onOpenChange(false)}
                            >
                                {t.common.cancel}
                            </Button>
                            <Button type="submit" disabled={pending}>
                                {pending && (
                                    <Loader2Icon className="animate-spin" />
                                )}
                                {ingredient
                                    ? t.ingredientDialog.save
                                    : t.ingredientDialog.submit}
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    );
};
