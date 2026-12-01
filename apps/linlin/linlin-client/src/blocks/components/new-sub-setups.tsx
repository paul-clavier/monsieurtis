import type { IngredientWithTags } from "@/api/ingredients";
import { useI18n } from "@/i18n/i18n";
import { slugify } from "@/utils/format";
import type { Tag } from "@monsieurtis/linlin-interfaces/domain/tag.entity";
import type { SetupCreateInput } from "@monsieurtis/linlin-interfaces/dto/setup.dto";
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
import { PlusIcon, Trash2Icon } from "lucide-react";
import type { Path } from "react-hook-form";
import { useFieldArray, useFormContext } from "react-hook-form";
import { IngredientsField } from "./ingredients-field";
import { TagMultiSelect } from "./tag-multi-select";

type FormPath = Path<SetupCreateInput>;

const EMPTY_SUB_SETUP: SetupCreateInput = {
    name: "",
    label: "",
    description: "",
    cookingDuration: 15,
    heatingDuration: 0,
    capacity: null,
    dressing: null,
    // isPublic omitted: a new sub-setup inherits its parent's visibility.
    tagNames: [],
    ingredients: [],
    subSetupIds: [],
    newSubSetups: [],
};

interface NewSubSetupsProps {
    path?: string;
    tags: Tag[];
    ingredients: IngredientWithTags[];
    depth?: number;
}

const MAX_DEPTH = 3;

export const NewSubSetups = ({
    path,
    tags,
    ingredients,
    depth = 0,
}: NewSubSetupsProps) => {
    const form = useFormContext<SetupCreateInput>();
    const { t } = useI18n();
    const name = (path ? `${path}.newSubSetups` : "newSubSetups") as never;
    const { fields, append, remove } = useFieldArray({
        control: form.control,
        name,
    });
    const at = (index: number, key: string) =>
        `${name}.${index}.${key}` as FormPath;

    return (
        <div className="new-sub-setups" data-depth={depth}>
            {fields.map((field, index) => (
                <fieldset key={field.id} className="new-sub-setup">
                    <div className="new-sub-setup-head">
                        <span className="eyebrow">{t.subSetups.heading}</span>
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            aria-label={t.subSetups.remove}
                            onClick={() => remove(index)}
                        >
                            <Trash2Icon />
                        </Button>
                    </div>
                    <FormField
                        control={form.control}
                        name={at(index, "label")}
                        render={({ field: input }) => (
                            <FormItem>
                                <FormLabel>{t.form.title}</FormLabel>
                                <FormControl>
                                    <Input
                                        name={input.name}
                                        ref={input.ref}
                                        onBlur={input.onBlur}
                                        value={String(input.value ?? "")}
                                        placeholder={
                                            t.subSetups.titlePlaceholder
                                        }
                                        onChange={(event) => {
                                            input.onChange(event.target.value);
                                            form.setValue(
                                                at(index, "name"),
                                                slugify(event.target.value),
                                                {
                                                    shouldValidate:
                                                        form.formState
                                                            .isSubmitted,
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
                        name={at(index, "name")}
                        render={() => (
                            <FormItem>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    <div className="grid gap-4 sm:grid-cols-2">
                        <FormField
                            control={form.control}
                            name={at(index, "cookingDuration")}
                            render={({ field: input }) => (
                                <FormItem>
                                    <FormLabel>
                                        {t.form.cookingDuration}
                                    </FormLabel>
                                    <FormControl>
                                        <Input
                                            type="number"
                                            min={0}
                                            step={5}
                                            name={input.name}
                                            ref={input.ref}
                                            onBlur={input.onBlur}
                                            value={
                                                Number.isNaN(input.value)
                                                    ? ""
                                                    : Number(input.value)
                                            }
                                            onChange={(event) =>
                                                input.onChange(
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
                            name={at(index, "heatingDuration")}
                            render={({ field: input }) => (
                                <FormItem>
                                    <FormLabel>
                                        {t.form.heatingDuration}
                                    </FormLabel>
                                    <FormControl>
                                        <Input
                                            type="number"
                                            min={0}
                                            step={5}
                                            name={input.name}
                                            ref={input.ref}
                                            onBlur={input.onBlur}
                                            value={
                                                Number.isNaN(input.value)
                                                    ? ""
                                                    : Number(input.value)
                                            }
                                            onChange={(event) =>
                                                input.onChange(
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
                            name={at(index, "capacity")}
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
                                                        : Number(
                                                              event.target
                                                                  .value,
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
                        name={at(index, "description")}
                        render={({ field: input }) => (
                            <FormItem>
                                <FormLabel>{t.form.method}</FormLabel>
                                <FormControl>
                                    <Textarea
                                        name={input.name}
                                        ref={input.ref}
                                        onBlur={input.onBlur}
                                        rows={3}
                                        value={String(input.value ?? "")}
                                        onChange={(event) =>
                                            input.onChange(event.target.value)
                                        }
                                    />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    <FormField
                        control={form.control}
                        name={at(index, "tagNames")}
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
                                        tags={tags}
                                    />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    <div className="flex flex-col gap-2">
                        <span className="eyebrow">{t.form.whatGoesIn}</span>
                        <IngredientsField
                            path={`${name}.${index}`}
                            ingredients={ingredients}
                            tags={tags}
                        />
                    </div>
                    {depth < MAX_DEPTH && (
                        <NewSubSetups
                            path={`${name}.${index}`}
                            tags={tags}
                            ingredients={ingredients}
                            depth={depth + 1}
                        />
                    )}
                </fieldset>
            ))}
            {depth < MAX_DEPTH + 1 && (
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="new-sub-setup-add"
                    onClick={() => append({ ...EMPTY_SUB_SETUP } as never)}
                >
                    <PlusIcon />
                    {depth === 0 ? t.subSetups.add : t.subSetups.addNested}
                </Button>
            )}
        </div>
    );
};
