import { ApiError } from "@/api/http";
import { useCreateIngredient } from "@/hooks/use-catalog-mutations";
import { slugify } from "@/utils/format";
import { zodResolver } from "@hookform/resolvers/zod";
import type { Ingredient } from "@monsieurtis/linlin-interfaces/domain/ingredient.entity";
import type { Tag } from "@monsieurtis/linlin-interfaces/domain/tag.entity";
import type {
    IngredientCreateDTO,
    IngredientCreateInput,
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
import { Loader2Icon } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { TagMultiSelect } from "./tag-multi-select";

interface CreateIngredientDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** Pre-fills the name, typically what was typed in the picker. */
    initialLabel: string;
    /** Tags the ingredient can be filed under. */
    tags: Tag[];
    onCreated: (ingredient: Ingredient) => void;
}

const defaultsFor = (label: string): IngredientCreateInput => ({
    label,
    name: slugify(label),
    defaultUnit: null,
    tagNames: [],
});

export const CreateIngredientDialog = ({
    open,
    onOpenChange,
    initialLabel,
    tags,
    onCreated,
}: CreateIngredientDialogProps) => {
    const [slugTouched, setSlugTouched] = useState(false);
    const createIngredient = useCreateIngredient();
    const form = useForm<IngredientCreateInput, unknown, IngredientCreateDTO>({
        resolver: zodResolver(IngredientCreate),
        defaultValues: defaultsFor(initialLabel),
    });

    useEffect(() => {
        if (open) {
            form.reset(defaultsFor(initialLabel));
            setSlugTouched(false);
        }
    }, [open, initialLabel, form]);

    const submit = form.handleSubmit((data) =>
        createIngredient.mutate(data, {
            onSuccess: ({ id }) => {
                toast.success(`${data.label} added to the pantry`);
                onCreated({
                    id,
                    name: data.name,
                    label: data.label,
                    defaultUnit: data.defaultUnit,
                });
                onOpenChange(false);
            },
            onError: (error) => {
                if (error instanceof ApiError && error.status === 409) {
                    form.setError("name", { message: error.message });
                } else {
                    toast.error(error.message);
                }
            },
        }),
    );

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>New ingredient</DialogTitle>
                    <DialogDescription>
                        Ingredients are shared: everyone can use them once
                        created.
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
                            name="label"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Name</FormLabel>
                                    <FormControl>
                                        <Input
                                            {...field}
                                            placeholder="Yuzu"
                                            autoFocus
                                            onChange={(event) => {
                                                field.onChange(event);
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
                        <FormField
                            control={form.control}
                            name="name"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Slug</FormLabel>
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
                                    <FormLabel>Usual unit</FormLabel>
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
                                                    {unit}
                                                </NativeSelectOption>
                                            ))}
                                        </NativeSelect>
                                    </FormControl>
                                    <FormDescription>
                                        Pre-filled when you add it to a setup.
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
                                    <FormLabel>Tags</FormLabel>
                                    <FormControl>
                                        <TagMultiSelect
                                            value={field.value ?? []}
                                            onChange={field.onChange}
                                            tags={tags}
                                            placeholder="vegetable, spice…"
                                            creatable={false}
                                        />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="ghost"
                                onClick={() => onOpenChange(false)}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                disabled={createIngredient.isPending}
                            >
                                {createIngredient.isPending && (
                                    <Loader2Icon className="animate-spin" />
                                )}
                                Create ingredient
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    );
};
