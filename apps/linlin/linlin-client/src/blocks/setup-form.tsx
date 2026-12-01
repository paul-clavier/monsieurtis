import type { IngredientWithTags } from "@/api/ingredients";
import { useI18n, useLocalizedResolver } from "@/i18n/i18n";
import { slugify } from "@/utils/format";
import { zodResolver } from "@hookform/resolvers/zod";
import type { Setup } from "@monsieurtis/linlin-interfaces/domain/setup.entity";
import type { TagCatalog } from "@monsieurtis/linlin-interfaces/domain/tag.entity";
import type {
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
import { Textarea } from "@monsieurtis/ui/components/textarea";
import { Loader2Icon, LockIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { IngredientsField } from "./components/ingredients-field";
import { NewSubSetups } from "./components/new-sub-setups";
import { MinutesInput } from "./components/number-inputs";
import { PhotoPicker } from "./components/photo-picker";
import { SubSetupPicker } from "./components/sub-setup-picker";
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

const DEFAULT_VALUES: SetupCreateInput = {
    name: "",
    label: "",
    description: "",
    cookingDuration: 30,
    heatingDuration: 0,
    capacity: null,
    dressing: null,
    isPublic: false,
    tagNames: [],
    ingredients: [],
    subSetupIds: [],
    newSubSetups: [],
};

const toNullableNumber = (value: string) =>
    value === "" ? null : Number(value);
const toNullableText = (value: string) => (value.trim() === "" ? null : value);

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
        defaultValues: initialValues ?? DEFAULT_VALUES,
    });
    const notSelf = (setup: Setup) => setup.id !== setupId;
    const isPublic = form.watch("isPublic") === true;
    const linkedPrivate = privateSetups.filter((setup) =>
        form.watch("subSetupIds").includes(setup.id),
    );

    return (
        <Form {...form}>
            <form
                className="setup-form"
                onSubmit={form.handleSubmit((setup) =>
                    onSubmit({ setup, photos }),
                )}
                noValidate
            >
                {/* Pinned to the sheet's top-right corner (see .sheet). */}
                <FormField
                    control={form.control}
                    name="isPublic"
                    render={({ field }) => (
                        <VisibilityToggle
                            className="setup-form-visibility"
                            isPublic={field.value === true}
                            onChange={field.onChange}
                        />
                    )}
                />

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
                    <div className="duration-grid grid grid-cols-3 gap-3 sm:gap-4">
                        {(["cookingDuration", "heatingDuration"] as const).map(
                            (name) => (
                                <FormField
                                    key={name}
                                    control={form.control}
                                    name={name}
                                    render={({ field, fieldState }) => (
                                        <FormItem>
                                            <FormLabel>
                                                {name === "cookingDuration"
                                                    ? t.form.cookingShort
                                                    : t.form.heatingShort}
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
                            ),
                        )}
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
                </Panel>

                <Panel title={t.form.whatGoesIn}>
                    <IngredientsField
                        ingredients={ingredients}
                        tagCatalog={tagCatalog}
                    />
                </Panel>

                <Panel title={t.form.method}>
                    <FormField
                        control={form.control}
                        name="description"
                        render={({ field }) => (
                            <FormItem>
                                <FormControl>
                                    <Textarea
                                        {...field}
                                        rows={6}
                                        aria-label={t.form.method}
                                        placeholder={t.form.methodPlaceholder}
                                    />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    <FormField
                        control={form.control}
                        name="dressing"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>{t.form.dressing}</FormLabel>
                                <FormControl>
                                    <Textarea
                                        name={field.name}
                                        ref={field.ref}
                                        onBlur={field.onBlur}
                                        rows={2}
                                        placeholder={t.form.dressingPlaceholder}
                                        value={field.value ?? ""}
                                        onChange={(event) =>
                                            field.onChange(
                                                toNullableText(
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
                    <FormField
                        control={form.control}
                        name="subSetupIds"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>{t.form.madeWith}</FormLabel>
                                <FormControl>
                                    <SubSetupPicker
                                        publicSetups={publicSetups.filter(
                                            notSelf,
                                        )}
                                        privateSetups={privateSetups.filter(
                                            notSelf,
                                        )}
                                        value={field.value}
                                        onChange={field.onChange}
                                    />
                                </FormControl>
                                {isPublic && linkedPrivate.length > 0 && (
                                    <p className="text-xs text-muted-foreground">
                                        <LockIcon className="mr-1 inline size-3" />
                                        {t.form.linkedPrivate(
                                            linkedPrivate
                                                .map((s) => s.label)
                                                .join(", "),
                                            linkedPrivate.length,
                                        )}
                                    </p>
                                )}
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    {!editing && (
                        <NewSubSetups
                            tagCatalog={tagCatalog}
                            ingredients={ingredients}
                        />
                    )}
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
