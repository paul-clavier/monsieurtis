import type { IngredientWithTags } from "@/api/ingredients";
import { useI18n, useLocalizedResolver } from "@/i18n/i18n";
import { slugify } from "@/utils/format";
import { zodResolver } from "@hookform/resolvers/zod";
import type { Setup } from "@monsieurtis/linlin-interfaces/domain/setup.entity";
import type { Tag } from "@monsieurtis/linlin-interfaces/domain/tag.entity";
import type {
    SetupCreateDTO,
    SetupCreateInput,
} from "@monsieurtis/linlin-interfaces/dto/setup.dto";
import { SetupCreate } from "@monsieurtis/linlin-interfaces/dto/setup.dto";
import { Button } from "@monsieurtis/ui/components/button";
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
import { Switch } from "@monsieurtis/ui/components/switch";
import { Textarea } from "@monsieurtis/ui/components/textarea";
import { GlobeIcon, Loader2Icon, LockIcon } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { IngredientsField } from "./components/ingredients-field";
import { NewSubSetups } from "./components/new-sub-setups";
import { PhotoPicker } from "./components/photo-picker";
import { SubSetupPicker } from "./components/sub-setup-picker";
import { TagMultiSelect } from "./components/tag-multi-select";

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
    tags: Tag[];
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

export const SetupForm = ({
    mode = "create",
    initialValues,
    setupId,
    publicSetups,
    privateSetups,
    tags,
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
                <section className="form-section">
                    <h2 className="form-section-title">{t.form.basics}</h2>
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
                                        autoFocus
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
                                        className="font-mono"
                                        placeholder={slugify(
                                            t.form.titlePlaceholder,
                                        )}
                                        onChange={(event) => {
                                            setSlugTouched(true);
                                            field.onChange(event);
                                        }}
                                    />
                                </FormControl>
                                <FormDescription>
                                    {t.form.slugHelp}
                                </FormDescription>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    <FormField
                        control={form.control}
                        name="description"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>{t.form.method}</FormLabel>
                                <FormControl>
                                    <Textarea
                                        {...field}
                                        rows={6}
                                        placeholder={t.form.methodPlaceholder}
                                    />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    <div className="grid gap-6 sm:grid-cols-2">
                        <FormField
                            control={form.control}
                            name="cookingDuration"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>
                                        {t.form.cookingDuration}
                                    </FormLabel>
                                    <FormControl>
                                        <Input
                                            type="number"
                                            min={0}
                                            step={5}
                                            name={field.name}
                                            ref={field.ref}
                                            onBlur={field.onBlur}
                                            value={
                                                Number.isNaN(field.value)
                                                    ? ""
                                                    : field.value
                                            }
                                            onChange={(event) =>
                                                field.onChange(
                                                    event.target.valueAsNumber,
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
                            name="heatingDuration"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>
                                        {t.form.heatingDuration}
                                    </FormLabel>
                                    <FormControl>
                                        <Input
                                            type="number"
                                            min={0}
                                            step={5}
                                            name={field.name}
                                            ref={field.ref}
                                            onBlur={field.onBlur}
                                            value={
                                                Number.isNaN(field.value)
                                                    ? ""
                                                    : field.value
                                            }
                                            onChange={(event) =>
                                                field.onChange(
                                                    event.target.valueAsNumber,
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
                            name="capacity"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>{t.form.serves}</FormLabel>
                                    <FormControl>
                                        <Input
                                            type="number"
                                            min={1}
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
                                <FormDescription>
                                    {t.form.dressingHelp}
                                </FormDescription>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                </section>

                <section className="form-section">
                    <h2 className="form-section-title">{t.form.whatGoesIn}</h2>
                    <IngredientsField ingredients={ingredients} tags={tags} />
                </section>

                <section className="form-section">
                    <h2 className="form-section-title">{t.form.whoCanSee}</h2>
                    <FormField
                        control={form.control}
                        name="isPublic"
                        render={({ field }) => (
                            <FormItem className="flex flex-row items-start gap-3">
                                <FormControl>
                                    <Switch
                                        checked={field.value === true}
                                        onCheckedChange={field.onChange}
                                    />
                                </FormControl>
                                <div className="flex flex-col gap-1">
                                    <FormLabel className="flex items-center gap-1.5">
                                        {field.value ? (
                                            <GlobeIcon className="size-4" />
                                        ) : (
                                            <LockIcon className="size-4" />
                                        )}
                                        {field.value
                                            ? t.common.public
                                            : t.common.private}
                                    </FormLabel>
                                    <FormDescription>
                                        {field.value
                                            ? editing
                                                ? t.form.publicHelpEdit
                                                : t.form.publicHelp
                                            : t.form.privateHelp}
                                    </FormDescription>
                                </div>
                            </FormItem>
                        )}
                    />
                    {isPublic && linkedPrivate.length > 0 && (
                        <p className="text-sm text-muted-foreground">
                            <LockIcon className="mr-1 inline size-3.5" />
                            {t.form.linkedPrivate(
                                linkedPrivate.map((s) => s.label).join(", "),
                                linkedPrivate.length,
                            )}
                        </p>
                    )}
                </section>

                <section className="form-section">
                    <h2 className="form-section-title">{t.form.inTheIndex}</h2>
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
                                        tags={tags}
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
                                <FormDescription>
                                    {t.form.madeWithHelp}
                                </FormDescription>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    {!editing && (
                        <div className="flex flex-col gap-3">
                            <span className="eyebrow">{t.form.orCreate}</span>
                            <NewSubSetups
                                tags={tags}
                                ingredients={ingredients}
                            />
                        </div>
                    )}
                </section>

                {!editing && (
                    <section className="form-section">
                        <h2 className="form-section-title">{t.form.photos}</h2>
                        <PhotoPicker value={photos} onChange={setPhotos} />
                    </section>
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
