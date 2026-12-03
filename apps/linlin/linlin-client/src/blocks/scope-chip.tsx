import type { SetupScope } from "@/api/setups";
import { useI18n } from "@/i18n/i18n";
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
import type { LucideIcon } from "lucide-react";
import {
    CheckIcon,
    ChevronDownIcon,
    LayersIcon,
    LayoutGridIcon,
    UtensilsIcon,
} from "lucide-react";
import { useState } from "react";

interface ScopeChipProps {
    value: SetupScope;
    onChange: (scope: SetupScope) => void;
}

/** Single-choice chip, styled like the tag category chips. */
export const ScopeChip = ({ value, onChange }: ScopeChipProps) => {
    const { t } = useI18n();
    const [open, setOpen] = useState(false);
    const choices: { value: SetupScope; label: string; icon: LucideIcon }[] = [
        { value: "all", label: t.filters.scopeAll, icon: LayoutGridIcon },
        { value: "root", label: t.filters.scopeRoot, icon: UtensilsIcon },
        { value: "nested", label: t.filters.scopeNested, icon: LayersIcon },
    ];
    const current = choices.find((choice) => choice.value === value);

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <button
                    type="button"
                    className="category-chip"
                    data-active={value !== "all" || undefined}
                    aria-label={t.filters.scopeLabel}
                >
                    <span className="category-chip-label">
                        {t.filters.scopeChip}
                    </span>
                    {value !== "all" && current && (
                        <span className="category-chip-value">
                            {current.label}
                        </span>
                    )}
                    <ChevronDownIcon />
                </button>
            </PopoverTrigger>
            <PopoverContent align="start" className="category-menu">
                <Command shouldFilter={false} className="bg-transparent">
                    <CommandList>
                        <CommandGroup>
                            {choices.map(
                                ({ value: choice, label, icon: Icon }) => (
                                    <CommandItem
                                        key={choice}
                                        value={choice}
                                        onSelect={() => {
                                            onChange(choice);
                                            setOpen(false);
                                        }}
                                    >
                                        <span className="category-check">
                                            {choice === value && <CheckIcon />}
                                        </span>
                                        <Icon className="size-3.5 opacity-60" />
                                        {label}
                                    </CommandItem>
                                ),
                            )}
                        </CommandGroup>
                    </CommandList>
                </Command>
            </PopoverContent>
        </Popover>
    );
};
