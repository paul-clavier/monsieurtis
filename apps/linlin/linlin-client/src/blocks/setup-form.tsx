import type { IngredientWithTags } from "@/api/ingredients";
import { useI18n, useLocalizedResolver } from "@/i18n/i18n";
import { formatDuration, slugify, totalDuration } from "@/utils/format";
import { zodResolver } from "@hookform/resolvers/zod";
import type { Setup } from "@monsieurtis/linlin-interfaces/domain/setup.entity";
import type { TagCatalog } from "@monsieurtis/linlin-interfaces/domain/tag.entity";
import type {
    SetupBlockDTO,
    SetupBlockInput,
    SetupCreateDTO,
    SetupCreateInput,
} from "@monsieurtis/linlin-interfaces/dto/setup.dto";
import { SetupCreate } from "@monsieurtis/linlin-interfaces/dto/setup.dto";
import { Button } from "@monsieurtis/ui/components/button";
import {
    Form,
    FormControl,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
} from "@monsieurtis/ui/components/form";
import { Input } from "@monsieurtis/ui/components/input";
import { ClockIcon, Loader2Icon, LockIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { BlocksField, defaultBlocks } from "./components/blocks-field";
import { IngredientsField } from "./components/ingredients-field";
import { durationLabel, MinutesInput } from "./components/number-inputs";
import { PhotoPicker } from "./components/photo-picker";
import { RootToggle } from "./components/root-toggle";
import { TagMultiSelect } from "./components/tag-multi-select";
import { VisibilityToggle } from "./components/visibility-toggle";

export interface SetupFormSubmit {
    setup: SetupCreateDTO;
    photos: File[];
}

interface SetupFormProps {
    /** `edit`: prefilled, slug kept, no new sub-setups nor photos. */
    mode?: "create" | "edit";
    /** Prefill (edit mode). */
    initialValues?: SetupCreateInput;
    /** The setup being edited: never offered as its own sub-setup. */
    setupId?: string;
    publicSetups: Setup[];
    privateSetups: Setup[];
    /** Every tag, to pick from. */
    tagCatalog: TagCatalog;
    ingredients: IngredientWithTags[];
    submitting: boolean;
    onSubmit: (values: SetupFormSubmit) => void;
    onCancel: () => void;
}

const DEFAULT_VALUES: Omit<SetupCreateInput, "blocks"> = {
    name: "",
    label: "",
    cookingDuration: 30,
    heatingDuration: 0,
    restDuration: 0,
    capacity: null,
    isPublic: false,
    isRoot: true,
    sourceUrl: null,
    tagNames: [],
    ingredients: [],
};

const toNullableNumber = (value: string) =>
    value === "" ? null : Number(value);

/** Text blocks left empty are not worth keeping, at any depth. */
const withoutEmptyText = (blocks: SetupBlockDTO[]): SetupBlockDTO[] =>
    blocks.flatMap((block): SetupBlockDTO[] => {
        if (block.kind === "text") return block.body.trim() ? [block] : [];
        if (block.kind === "setup") return [block];
        return [
            {
                ...block,
                setup: {
                    ...block.setup,
                    blocks: withoutEmptyText(block.setup.blocks),
                },
            },
        ];
    });

/** Minutes, or 0 while the field is being typed in. */
const minutes = (value: unknown) =>
    typeof value === "number" && Number.isFinite(value) ? value : 0;

/** A titled block of the form. */
const Panel = ({ title, children }: { title: string; children: ReactNode }) => (
    <section className="form-panel">
        <h2 className="form-panel-title">{title}</h2>
        {children}
    </section>
);

export const SetupForm = ({
    mode = "create",
    initialValues,
    setupId,
    publicSetups,
    privateSetups,
    tagCatalog,
    ingredients,
    submitting,
    onSubmit,
    onCancel,
}: SetupFormProps) => {
    const [photos, setPhotos] = useState<File[]>([]);
    const editing = mode === "edit";
    const { t } = useI18n();
    // Editing keeps the slug: links to the setup may already be shared.
    const [slugTouched, setSlugTouched] = useState(editing);
    const resolver = useLocalizedResolver(zodResolver(SetupCreate));
    const form = useForm<SetupCreateInput, unknown, SetupCreateDTO>({
        resolver,
        defaultValues: initialValues ?? {
            ...DEFAULT_VALUES,
            blocks: defaultBlocks(t),
        },
    });
    // Public ones first; the viewer's own public setups are in both lists.
    const candidates = [
        ...publicSetups,
        ...privateSetups.filter(
            (setup) => !publicSetups.some((other) => other.id === setup.id),
        ),
    ].filter((setup) => setup.id !== setupId);
    const byId = new Map(candidates.map((setup) => [setup.id, setup]));
    const isPublic = form.watch("isPublic") === true;
    const blocks: SetupBlockInput[] = form.watch("blocks") ?? [];
    const shownIds = blocks.flatMap((block) =>
        block.kind === "setup" ? [block.subSetupId] : [],
    );
    const linkedPrivate = privateSetups.filter((setup) =>
        shownIds.includes(setup.id),
    );
    // Sub-recipes picked or being created, with their durations.
    const subRecipeMinutes = blocks.flatMap((block) => {
        if (block.kind === "newSetup") {
            return [
                minutes(block.setup.cookingDuration) +
                    minutes(block.setup.heatingDuration) +
                    minutes(block.setup.restDuration),
            ];
        }
        const setup = block.kind === "setup" && byId.get(block.subSetupId);
        return setup ? [totalDuration(setup)] : [];
    });

    return (
        <Form {...form}>
            <form
                className="setup-form"
                onSubmit={form.handleSubmit((setup) =>
                    onSubmit({
                        setup: {
                            ...setup,
                            blocks: withoutEmptyText(setup.blocks),
                        },
                        photos,
                    }),
                )}
                noValidate
            >
                {/* Pinned to the sheet's top-right corner (see .sheet). */}
                <div className="setup-form-switches">
                    <FormField
                        control={form.control}
                        name="isRoot"
                        render={({ field }) => (
                            <RootToggle
                                isRoot={field.value === true}
                                onChange={field.onChange}
                            />
                        )}
                    />
                    <FormField
                        control={form.control}
                        name="isPublic"
                        render={({ field }) => (
                            <VisibilityToggle
                                isPublic={field.value === true}
                                onChange={field.onChange}
                            />
                        )}
                    />
                </div>

                <Panel title={t.form.basics}>
                    <FormField
                        control={form.control}
                        name="label"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>{t.form.title}</FormLabel>
                                <FormControl>
                                    <Input
                                        {...field}
                                        className="title-input"
                                        placeholder={t.form.titlePlaceholder}
                                        autoFocus={!editing}
                                        onChange={(event) => {
                                            field.onChange(event);
                                            if (!slugTouched) {
                                                form.setValue(
                                                    "name",
                                                    slugify(event.target.value),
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
                                <FormLabel>{t.form.slug}</FormLabel>
                                <FormControl>
                                    <Input
                                        {...field}
                                        className="font-mono text-sm"
                                        placeholder={slugify(
                                            t.form.titlePlaceholder,
                                        )}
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
                    <div className="duration-grid grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
                        {(
                            [
                                "cookingDuration",
                                "heatingDuration",
                                "restDuration",
                            ] as const
                        ).map((name) => (
                            <FormField
                                key={name}
                                control={form.control}
                                name={name}
                                render={({ field, fieldState }) => (
                                    <FormItem>
                                        <FormLabel>
                                            {durationLabel(name, t)}
                                        </FormLabel>
                                        <FormControl>
                                            <MinutesInput
                                                {...field}
                                                aria-invalid={
                                                    !!fieldState.error
                                                }
                                            />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                        ))}
                        <FormField
                            control={form.control}
                            name="capacity"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>{t.form.serves}</FormLabel>
                                    <FormControl>
                                        <Input
                                            type="number"
                                            min={1}
                                            inputMode="numeric"
                                            placeholder="—"
                                            name={field.name}
                                            ref={field.ref}
                                            onBlur={field.onBlur}
                                            value={field.value ?? ""}
                                            onChange={(event) =>
                                                field.onChange(
                                                    toNullableNumber(
                                                        event.target.value,
                                                    ),
                                                )
                                            }
                                        />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                    </div>
                    <FormField
                        control={form.control}
                        name="sourceUrl"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>{t.form.source}</FormLabel>
                                <FormControl>
                                    <Input
                                        type="url"
                                        inputMode="url"
                                        placeholder={t.form.sourcePlaceholder}
                                        name={field.name}
                                        ref={field.ref}
                                        onBlur={field.onBlur}
                                        value={field.value ?? ""}
                                        onChange={(event) =>
                                            field.onChange(
                                                event.target.value.trim() ||
                                                    null,
                                            )
                                        }
                                    />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    {subRecipeMinutes.length > 0 && (
                        <p className="-mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
                            <ClockIcon className="size-3.5" />
                            {t.blocks.subRecipesSum(
                                formatDuration(
                                    subRecipeMinutes.reduce(
                                        (sum, value) => sum + value,
                                        0,
                                    ),
                                ),
                            )}
                        </p>
                    )}
                </Panel>

                <Panel title={t.form.whatGoesIn}>
                    <IngredientsField
                        ingredients={ingredients}
                        tagCatalog={tagCatalog}
                    />
                </Panel>

                <Panel title={t.blocks.title}>
                    <BlocksField
                        mode={mode}
                        setups={candidates}
                        tagCatalog={tagCatalog}
                        ingredients={ingredients}
                    />
                    {isPublic && linkedPrivate.length > 0 && (
                        <p className="text-xs text-muted-foreground">
                            <LockIcon className="mr-1 inline size-3" />
                            {t.form.linkedPrivate(
                                linkedPrivate.map((s) => s.label).join(", "),
                                linkedPrivate.length,
                            )}
                        </p>
                    )}
                </Panel>

                <Panel title={t.form.inTheIndex}>
                    <FormField
                        control={form.control}
                        name="tagNames"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>{t.form.tags}</FormLabel>
                                <FormControl>
                                    <TagMultiSelect
                                        value={field.value}
                                        onChange={field.onChange}
                                        catalog={tagCatalog}
                                    />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                </Panel>

                {!editing && (
                    <Panel title={t.form.photos}>
                        <PhotoPicker value={photos} onChange={setPhotos} />
                    </Panel>
                )}

                <div className="flex justify-end gap-3">
                    <Button type="button" variant="ghost" onClick={onCancel}>
                        {t.common.cancel}
                    </Button>
                    <Button type="submit" size="lg" disabled={submitting}>
                        {submitting && <Loader2Icon className="animate-spin" />}
                        {editing ? t.form.save : t.form.create}
                    </Button>
                </div>
            </form>
        </Form>
    );
};
