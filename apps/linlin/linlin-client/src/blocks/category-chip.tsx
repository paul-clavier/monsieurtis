import { useI18n } from "@/i18n/i18n";
import type { FlatTag } from "@/utils/tags";
import {
    Command,
    CommandGroup,
    CommandItem,
    CommandList,
} from "@monsieurtis/ui/components/command";
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@monsieurtis/ui/components/popover";
import { CheckIcon, ChevronDownIcon } from "lucide-react";

export interface CategorySection {
    key: string;
    /** Shown above the section (a group name). */
    heading?: string;
    /** Tags with their depth relative to the chip, in display order. */
    items: FlatTag[];
}

interface CategoryChipProps {
    label: string;
    sections: CategorySection[];
    selected: string[];
    onToggle: (name: string) => void;
}

/**
 * A filter chip opening a menu of tags. Tags below others are indented:
 * picking a parent matches everything below it.
 */
export const CategoryChip = ({
    label,
    sections,
    selected,
    onToggle,
}: CategoryChipProps) => {
    const { t } = useI18n();
    const names = sections.flatMap((section) =>
        section.items.map((item) => item.tag.name),
    );
    const active = names.filter((name) => selected.includes(name));
    const summary =
        active.length === 0
            ? null
            : active.length === 1
              ? active[0]
              : t.filters.selectedCount(active.length);

    return (
        <Popover>
            <PopoverTrigger asChild>
                <button
                    type="button"
                    className="category-chip"
                    data-active={active.length > 0 || undefined}
                >
                    <span className="category-chip-label">{label}</span>
                    {summary && (
                        <span className="category-chip-value">{summary}</span>
                    )}
                    <ChevronDownIcon />
                </button>
            </PopoverTrigger>
            <PopoverContent align="start" className="category-menu">
                <Command shouldFilter={false} className="bg-transparent">
                    <CommandList>
                        {sections.map((section) => (
                            <CommandGroup
                                key={section.key}
                                heading={section.heading}
                            >
                                {section.items.map(({ tag, depth }) => (
                                    <CommandItem
                                        key={tag.name}
                                        value={tag.name}
                                        onSelect={() => onToggle(tag.name)}
                                        style={{
                                            paddingLeft: `${0.6 + depth * 0.9}rem`,
                                        }}
                                    >
                                        <span className="category-check">
                                            {selected.includes(tag.name) && (
                                                <CheckIcon />
                                            )}
                                        </span>
                                        {tag.name}
                                    </CommandItem>
                                ))}
                            </CommandGroup>
                        ))}
                    </CommandList>
                </Command>
            </PopoverContent>
        </Popover>
    );
};
