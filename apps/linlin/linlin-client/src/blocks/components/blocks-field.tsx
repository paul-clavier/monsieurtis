import type { IngredientWithTags } from "@/api/ingredients";
import { useSortableRows } from "@/hooks/use-sortable-rows";
import { useI18n } from "@/i18n/i18n";
import type { Messages } from "@/i18n/messages";
import { slugify } from "@/utils/format";
import type { Setup } from "@monsieurtis/linlin-interfaces/domain/setup.entity";
import type { TagCatalog } from "@monsieurtis/linlin-interfaces/domain/tag.entity";
import type {
    SetupBlockInput,
    SetupCreateInput,
} from "@monsieurtis/linlin-interfaces/dto/setup.dto";
import { Button } from "@monsieurtis/ui/components/button";
import {
    FormControl,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
} from "@monsieurtis/ui/components/form";
import { Input } from "@monsieurtis/ui/components/input";
import { Textarea } from "@monsieurtis/ui/components/textarea";
import {
    BookOpenIcon,
    GripVerticalIcon,
    PlusIcon,
    TextIcon,
    Trash2Icon,
} from "lucide-react";
import type { Path } from "react-hook-form";
import { useFieldArray, useFormContext, useWatch } from "react-hook-form";
import { IngredientsField } from "./ingredients-field";
import { MinutesInput } from "./number-inputs";
import { RootToggle } from "./root-toggle";
import { SetupPicker } from "./setup-picker";
import { TagMultiSelect } from "./tag-multi-select";

type FormPath = Path<SetupCreateInput>;

/** How deep new sub-recipes can nest inside one another. */
const MAX_DEPTH = 3;

export const textBlock = (title = ""): SetupBlockInput => ({
    kind: "text",
    title,
    body: "",
});

/** What a new setup's write-up starts with: its method, then its dressing. */
export const defaultBlocks = (t: Messages): SetupBlockInput[] => [
    textBlock(t.form.method),
    textBlock(t.form.dressing),
];

const newRecipeBlock = (t: Messages): SetupBlockInput => ({
    kind: "newSetup",
    setup: {
        name: "",
        label: "",
        cookingDuration: 15,
        heatingDuration: 0,
        capacity: null,
        // isPublic omitted: a new sub-setup inherits its parent's visibility.
        isRoot: false,
        tagNames: [],
        ingredients: [],
        blocks: [textBlock(t.form.method)],
    },
});

export interface BlocksFieldProps {
    /** Form path of the setup these blocks belong to; root setup if omitted. */
    path?: string;
    /** `create`: sub-recipes can also be created on the spot. */
    mode: "create" | "edit";
    /** Existing setups a block can show (never the setup being edited). */
    setups: Setup[];
    tagCatalog: TagCatalog;
    ingredients: IngredientWithTags[];
    depth?: number;
}

/**
 * A setup's write-up: text and sub-recipes, in reading order. Blocks can be
 * added, removed and dragged around.
 */
export const BlocksField = ({
    path,
    mode,
    setups,
    tagCatalog,
    ingredients,
    depth = 0,
}: BlocksFieldProps) => {
    const form = useFormContext<SetupCreateInput>();
    const { t } = useI18n();
    const name = (path ? `${path}.blocks` : "blocks") as "blocks";
    const { fields, append, remove, move } = useFieldArray({
        control: form.control,
        name,
    });
    const watched: unknown = useWatch({ control: form.control, name });
    const blocks = (watched ?? []) as SetupBlockInput[];
    const at = (index: number, key: string) =>
        `${name}.${index}.${key}` as FormPath;
    const { rowProps, gripProps } = useSortableRows(
        fields.map((field) => field.id),
        move,
    );
    const byId = new Map(setups.map((setup) => [setup.id, setup]));
    const canCreate = mode === "create" && depth < MAX_DEPTH;

    return (
        <div className="setup-blocks" data-depth={depth}>
            {fields.length === 0 && (
                <p className="text-sm text-muted-foreground">
                    {t.blocks.empty}
                </p>
            )}
            {fields.length > 0 && (
                <ol className="flex flex-col gap-3">
                    {fields.map((field, index) => {
                        const block = blocks[index];
                        if (!block) return null;
                        return (
                            <li
                                key={field.id}
                                className="setup-block"
                                data-kind={block.kind}
                                {...rowProps(index)}
                            >
                                <div className="setup-block-head">
                                    <button
                                        className="ingredient-grip"
                                        aria-label={t.blocks.reorder}
                                        title={t.blocks.reorder}
                                        {...gripProps(index)}
                                    >
                                        <GripVerticalIcon />
                                    </button>
                                    <span className="eyebrow flex-1">
                                        {block.kind === "text"
                                            ? t.blocks.text
                                            : block.kind === "setup"
                                              ? t.blocks.recipe
                                              : t.blocks.newRecipe}
                                    </span>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon-xs"
                                        aria-label={t.blocks.remove}
                                        title={t.blocks.remove}
                                        onClick={() => remove(index)}
                                    >
                                        <Trash2Icon />
                                    </Button>
                                </div>
                                {block.kind === "text" && (
                                    <>
                                        <FormField
                                            control={form.control}
                                            name={at(index, "title")}
                                            render={({ field: input }) => (
                                                <FormItem>
                                                    <FormControl>
                                                        <Input
                                                            name={input.name}
                                                            ref={input.ref}
                                                            onBlur={
                                                                input.onBlur
                                                            }
                                                            value={String(
                                                                input.value ??
                                                                    "",
                                                            )}
                                                            onChange={(event) =>
                                                                input.onChange(
                                                                    event.target
                                                                        .value,
                                                                )
                                                            }
                                                            className="setup-block-title"
                                                            aria-label={
                                                                t.form.title
                                                            }
                                                            placeholder={
                                                                t.blocks
                                                                    .headingPlaceholder
                                                            }
                                                        />
                                                    </FormControl>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />
                                        <FormField
                                            control={form.control}
                                            name={at(index, "body")}
                                            render={({ field: input }) => (
                                                <FormItem>
                                                    <FormControl>
                                                        <Textarea
                                                            name={input.name}
                                                            ref={input.ref}
                                                            onBlur={
                                                                input.onBlur
                                                            }
                                                            value={String(
                                                                input.value ??
                                                                    "",
                                                            )}
                                                            onChange={(event) =>
                                                                input.onChange(
                                                                    event.target
                                                                        .value,
                                                                )
                                                            }
                                                            rows={4}
                                                            aria-label={
                                                                block.title ||
                                                                t.blocks.text
                                                            }
                                                            placeholder={
                                                                t.form
                                                                    .methodPlaceholder
                                                            }
                                                        />
                                                    </FormControl>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />
                                    </>
                                )}
                                {block.kind === "setup" && (
                                    <FormField
                                        control={form.control}
                                        name={at(index, "subSetupId")}
                                        render={({
                                            field: input,
                                            fieldState,
                                        }) => {
                                            const used = new Set(
                                                blocks.flatMap((other, i) =>
                                                    other.kind === "setup" &&
                                                    i !== index
                                                        ? [other.subSetupId]
                                                        : [],
                                                ),
                                            );
                                            return (
                                                <FormItem>
                                                    <SetupPicker
                                                        inputRef={input.ref}
                                                        invalid={
                                                            !!fieldState.error
                                                        }
                                                        setups={setups.filter(
                                                            (setup) =>
                                                                !used.has(
                                                                    setup.id,
                                                                ),
                                                        )}
                                                        value={
                                                            byId.get(
                                                                block.subSetupId,
                                                            ) ?? null
                                                        }
                                                        onChange={(setup) =>
                                                            input.onChange(
                                                                setup?.id ?? "",
                                                            )
                                                        }
                                                    />
                                                    <FormMessage />
                                                </FormItem>
                                            );
                                        }}
                                    />
                                )}
                                {block.kind === "newSetup" && (
                                    <NewRecipeFields
                                        path={`${name}.${index}.setup`}
                                        setups={setups}
                                        tagCatalog={tagCatalog}
                                        ingredients={ingredients}
                                        depth={depth}
                                    />
                                )}
                            </li>
                        );
                    })}
                </ol>
            )}
            <FormField
                control={form.control}
                name={name}
                render={() => (
                    <FormItem>
                        <FormMessage />
                    </FormItem>
                )}
            />
            <div className="setup-blocks-add">
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => append(textBlock())}
                >
                    <TextIcon />
                    {t.blocks.addText}
                </Button>
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => append({ kind: "setup", subSetupId: "" })}
                >
                    <BookOpenIcon />
                    {t.blocks.addRecipe}
                </Button>
                {canCreate && (
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => append(newRecipeBlock(t))}
                    >
                        <PlusIcon />
                        {t.blocks.createRecipe}
                    </Button>
                )}
            </div>
        </div>
    );
};

/** A sub-recipe created along with its parent, with its own write-up. */
const NewRecipeFields = ({
    path,
    setups,
    tagCatalog,
    ingredients,
    depth,
}: {
    path: string;
    setups: Setup[];
    tagCatalog: TagCatalog;
    ingredients: IngredientWithTags[];
    depth: number;
}) => {
    const form = useFormContext<SetupCreateInput>();
    const { t } = useI18n();
    const at = (key: string) => `${path}.${key}` as FormPath;

    return (
        <div className="flex flex-col gap-4">
            <FormField
                control={form.control}
                name={at("isRoot")}
                render={({ field: input }) => (
                    <RootToggle
                        className="self-end"
                        isRoot={input.value === true}
                        onChange={input.onChange}
                    />
                )}
            />
            <FormField
                control={form.control}
                name={at("label")}
                render={({ field: input }) => (
                    <FormItem>
                        <FormLabel>{t.form.title}</FormLabel>
                        <FormControl>
                            <Input
                                name={input.name}
                                ref={input.ref}
                                onBlur={input.onBlur}
                                value={String(input.value ?? "")}
                                placeholder={t.blocks.recipeTitlePlaceholder}
                                onChange={(event) => {
                                    input.onChange(event.target.value);
                                    form.setValue(
                                        at("name"),
                                        slugify(event.target.value),
                                        {
                                            shouldValidate:
                                                form.formState.isSubmitted,
                                        },
                                    );
                                }}
                            />
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                )}
            />
            <FormField
                control={form.control}
                name={at("name")}
                render={() => (
                    <FormItem>
                        <FormMessage />
                    </FormItem>
                )}
            />
            <div className="duration-grid grid grid-cols-3 gap-3 sm:gap-4">
                {(["cookingDuration", "heatingDuration"] as const).map(
                    (key) => (
                        <FormField
                            key={key}
                            control={form.control}
                            name={at(key)}
                            render={({ field: input, fieldState }) => (
                                <FormItem>
                                    <FormLabel>
                                        {key === "cookingDuration"
                                            ? t.form.cookingShort
                                            : t.form.heatingShort}
                                    </FormLabel>
                                    <FormControl>
                                        <MinutesInput
                                            name={input.name}
                                            ref={input.ref}
                                            onBlur={input.onBlur}
                                            value={input.value}
                                            onChange={input.onChange}
                                            aria-invalid={!!fieldState.error}
                                        />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                    ),
                )}
                <FormField
                    control={form.control}
                    name={at("capacity")}
                    render={({ field: input }) => (
                        <FormItem>
                            <FormLabel>{t.form.serves}</FormLabel>
                            <FormControl>
                                <Input
                                    type="number"
                                    min={1}
                                    placeholder="—"
                                    name={input.name}
                                    ref={input.ref}
                                    onBlur={input.onBlur}
                                    value={Number(input.value) || ""}
                                    onChange={(event) =>
                                        input.onChange(
                                            event.target.value === ""
                                                ? null
                                                : Number(event.target.value),
                                        )
                                    }
                                />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />
            </div>
            <div className="flex flex-col gap-2">
                <span className="eyebrow">{t.form.whatGoesIn}</span>
                <IngredientsField
                    path={path}
                    ingredients={ingredients}
                    tagCatalog={tagCatalog}
                />
            </div>
            <div className="flex flex-col gap-2">
                <span className="eyebrow">{t.blocks.title}</span>
                <BlocksField
                    path={path}
                    mode="create"
                    setups={setups}
                    tagCatalog={tagCatalog}
                    ingredients={ingredients}
                    depth={depth + 1}
                />
            </div>
            <FormField
                control={form.control}
                name={at("tagNames")}
                render={({ field: input }) => (
                    <FormItem>
                        <FormLabel>{t.form.tags}</FormLabel>
                        <FormControl>
                            <TagMultiSelect
                                value={
                                    Array.isArray(input.value)
                                        ? input.value.map(String)
                                        : []
                                }
                                onChange={input.onChange}
                                catalog={tagCatalog}
                            />
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                )}
            />
        </div>
    );
};
