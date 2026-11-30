import { useI18n } from "@/i18n/i18n";
import type { Tag } from "@monsieurtis/linlin-interfaces/domain/tag.entity";
import { Button } from "@monsieurtis/ui/components/button";
import {
    Combobox,
    ComboboxChip,
    ComboboxChips,
    ComboboxChipsInput,
    ComboboxContent,
    ComboboxEmpty,
    ComboboxItem,
    ComboboxList,
    ComboboxValue,
    useComboboxAnchor,
} from "@monsieurtis/ui/components/combobox";
import { PlusIcon } from "lucide-react";
import { useState } from "react";
import { CreateTagDialog } from "./create-tag-dialog";

interface TagMultiSelectProps {
    id?: string;
    value: string[];
    onChange: (value: string[]) => void;
    /** Every tag that can be picked. */
    tags: Tag[];
    placeholder?: string;
    /** Offer to create a tag that does not exist yet. */
    creatable?: boolean;
}

const categoriesOf = (tags: Tag[]) =>
    [
        ...new Set(
            tags
                .map((tag) => tag.categoryName)
                .filter((name): name is string => name !== null),
        ),
    ].sort();

/** Pick tags among existing ones; optionally create a missing one. */
export const TagMultiSelect = ({
    id,
    value,
    onChange,
    tags,
    placeholder,
    creatable = true,
}: TagMultiSelectProps) => {
    const anchor = useComboboxAnchor();
    const { t } = useI18n();
    const [query, setQuery] = useState("");
    const [creating, setCreating] = useState<string | null>(null);

    // A tag created a moment ago may not be in `tags` until the refetch lands.
    const selected = value.map(
        (name) =>
            tags.find((tag) => tag.name === name) ?? {
                name,
                categoryName: null,
            },
    );
    const draft = query.trim().toLowerCase();
    const canCreate =
        creatable && draft !== "" && !tags.some((tag) => tag.name === draft);
    const hasMatch = tags.some((tag) => tag.name.includes(draft));

    const openCreate = (name: string) => {
        setCreating(name);
        setQuery("");
    };

    return (
        <div className="flex flex-col items-start gap-2">
            <Combobox
                multiple
                autoHighlight
                items={tags}
                value={selected}
                onValueChange={(next: Tag[], details) => {
                    // Base UI clears the whole selection on Escape: keep it.
                    if (details.reason === "escape-key") return;
                    onChange(next.map((tag) => tag.name));
                }}
                inputValue={query}
                onInputValueChange={setQuery}
                itemToStringLabel={(tag: Tag) => tag.name}
                isItemEqualToValue={(a: Tag, b: Tag) => a.name === b.name}
            >
                <ComboboxChips ref={anchor} className="w-full">
                    <ComboboxValue>
                        {(values: Tag[]) =>
                            values.map((tag) => (
                                <ComboboxChip key={tag.name}>
                                    {tag.name}
                                </ComboboxChip>
                            ))
                        }
                    </ComboboxValue>
                    <ComboboxChipsInput
                        id={id}
                        placeholder={
                            selected.length
                                ? ""
                                : (placeholder ?? t.tagSelect.placeholder)
                        }
                        // Enter picks the highlighted tag (Base UI skips that
                        // if the event is default-prevented, so only block it
                        // when there is nothing to pick): it must never
                        // submit the setup.
                        onKeyDown={(event) => {
                            if (event.key !== "Enter") return;
                            if (draft === "" || !hasMatch) {
                                event.preventDefault();
                                if (canCreate) openCreate(draft);
                            }
                        }}
                    />
                </ComboboxChips>
                <ComboboxContent anchor={anchor}>
                    <ComboboxEmpty>{t.tagSelect.empty}</ComboboxEmpty>
                    <ComboboxList>
                        {(tag: Tag) => (
                            <ComboboxItem key={tag.name} value={tag}>
                                <span className="flex-1">{tag.name}</span>
                                {tag.categoryName && (
                                    <span className="text-xs text-muted-foreground">
                                        {tag.categoryName}
                                    </span>
                                )}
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
                                onClick={() => openCreate(draft)}
                            >
                                <PlusIcon />
                                {t.tagSelect.create(draft)}
                            </Button>
                        </div>
                    )}
                </ComboboxContent>
            </Combobox>
            {creatable && (
                <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="h-auto px-0 text-muted-foreground"
                    onClick={() => openCreate("")}
                >
                    <PlusIcon />
                    {t.tagSelect.new}
                </Button>
            )}
            {creatable && (
                <CreateTagDialog
                    open={creating !== null}
                    onOpenChange={(open) => !open && setCreating(null)}
                    initialName={creating ?? ""}
                    categories={categoriesOf(tags)}
                    onCreated={(tag) =>
                        onChange(
                            value.includes(tag.name)
                                ? value
                                : [...value, tag.name],
                        )
                    }
                />
            )}
        </div>
    );
};
