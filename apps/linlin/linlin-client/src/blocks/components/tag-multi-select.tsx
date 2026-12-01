import { useI18n } from "@/i18n/i18n";
import { ancestorsLabel, flattenBranch, useTagTree } from "@/utils/tags";
import type {
    Tag,
    TagCatalog,
} from "@monsieurtis/linlin-interfaces/domain/tag.entity";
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
import { LinkIcon, PlusIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { TagDialog } from "./tag-dialog";

interface TagMultiSelectProps {
    id?: string;
    /** The picked tags. Their parents are shown, never stored. */
    value: string[];
    onChange: (value: string[]) => void;
    /** Every tag that can be picked, with its groups. */
    catalog: TagCatalog;
    placeholder?: string;
    /** Offer to create a tag that does not exist yet. */
    creatable?: boolean;
}

/**
 * Pick tags among existing ones; optionally create a missing one. Picking a
 * tag shows its parents as locked chips: they come with it.
 */
export const TagMultiSelect = ({
    id,
    value,
    onChange,
    catalog,
    placeholder,
    creatable = true,
}: TagMultiSelectProps) => {
    const anchor = useComboboxAnchor();
    const { t } = useI18n();
    const tree = useTagTree(catalog);
    const [query, setQuery] = useState("");
    const [creating, setCreating] = useState<string | null>(null);

    // Tree order, so children follow their parent in the list.
    const items = useMemo(
        () => flattenBranch(tree.branch()).map((entry) => entry.tag),
        [tree],
    );
    const searchLabel = (tag: Tag) =>
        [ancestorsLabel(tree, tag.name), tag.name].filter(Boolean).join(" ");

    // A tag created a moment ago may not be in the catalog until the refetch.
    const known = (name: string): Tag =>
        tree.get(name) ?? { name, parentName: null, groupId: null };
    const implied = tree.impliedBy(value);
    // Parents first, top-down, then the picked tags.
    const shown = [
        ...[...implied.keys()]
            .filter((name) => !value.includes(name))
            .sort(
                (a, b) =>
                    tree.ancestorsOf(a).length - tree.ancestorsOf(b).length,
            ),
        ...value,
    ].map(known);

    const draft = query.trim().toLowerCase();
    const canCreate = creatable && draft !== "" && !tree.get(draft);
    const hasMatch = items.some((tag) => searchLabel(tag).includes(draft));

    const openCreate = (name: string) => {
        setCreating(name);
        setQuery("");
    };

    return (
        <div className="flex flex-col items-start gap-2">
            <Combobox
                multiple
                autoHighlight
                items={items}
                value={shown}
                onValueChange={(next: Tag[], details) => {
                    // Base UI clears the whole selection on Escape: keep it.
                    if (details.reason === "escape-key") return;
                    // Parents brought along are shown, not picked.
                    onChange(
                        next
                            .map((tag) => tag.name)
                            .filter(
                                (name) =>
                                    value.includes(name) || !implied.has(name),
                            ),
                    );
                }}
                inputValue={query}
                onInputValueChange={setQuery}
                itemToStringLabel={searchLabel}
                isItemEqualToValue={(a: Tag, b: Tag) => a.name === b.name}
            >
                <ComboboxChips ref={anchor} className="w-full">
                    <ComboboxValue>
                        {(values: Tag[]) =>
                            values.map((tag) => {
                                const by = implied.get(tag.name);
                                return by ? (
                                    <ComboboxChip
                                        key={tag.name}
                                        showRemove={false}
                                        className="tag-chip-implied"
                                        title={t.tagSelect.impliedBy(by)}
                                    >
                                        <LinkIcon className="size-3" />
                                        {tag.name}
                                    </ComboboxChip>
                                ) : (
                                    <ComboboxChip key={tag.name}>
                                        {tag.name}
                                    </ComboboxChip>
                                );
                            })
                        }
                    </ComboboxValue>
                    <ComboboxChipsInput
                        id={id}
                        placeholder={
                            shown.length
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
                        {(tag: Tag) => {
                            const ancestors = ancestorsLabel(tree, tag.name);
                            const group = tree.groupOf(tag);
                            return (
                                <ComboboxItem
                                    key={tag.name}
                                    value={tag}
                                    // A parent brought along stays while its
                                    // children are picked.
                                    disabled={
                                        implied.has(tag.name) &&
                                        !value.includes(tag.name)
                                    }
                                >
                                    <span className="flex-1 truncate">
                                        {ancestors && (
                                            <span className="text-muted-foreground">
                                                {ancestors} ›{" "}
                                            </span>
                                        )}
                                        {tag.name}
                                        {group && (
                                            <span className="text-muted-foreground">
                                                {" "}
                                                ({group.name})
                                            </span>
                                        )}
                                    </span>
                                </ComboboxItem>
                            );
                        }}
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
                <TagDialog
                    open={creating !== null}
                    onOpenChange={(open) => !open && setCreating(null)}
                    catalog={catalog}
                    initialName={creating ?? ""}
                    onSaved={(tag) =>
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
