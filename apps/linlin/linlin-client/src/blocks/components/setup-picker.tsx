import { useI18n } from "@/i18n/i18n";
import { formatDuration, totalDuration } from "@/utils/format";
import type { Setup } from "@monsieurtis/linlin-interfaces/domain/setup.entity";
import {
    Combobox,
    ComboboxContent,
    ComboboxEmpty,
    ComboboxInput,
    ComboboxItem,
    ComboboxList,
} from "@monsieurtis/ui/components/combobox";
import { GlobeIcon, LockIcon } from "lucide-react";
import type { KeyboardEvent, Ref } from "react";
import { useEffect, useState } from "react";

interface SetupPickerProps {
    /** Setups to pick from: public ones and the viewer's private ones. */
    setups: Setup[];
    value: Setup | null;
    onChange: (setup: Setup | null) => void;
    invalid?: boolean;
    inputRef?: Ref<HTMLInputElement>;
}

/** Enter picks the highlighted setup; it must not submit the form. */
const preventSubmitOnEnter = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") event.preventDefault();
};

export const VisibilityIcon = ({ setup }: { setup: Setup }) => {
    const { t } = useI18n();
    return setup.isPublic ? (
        <GlobeIcon
            className="size-3 shrink-0 opacity-60"
            aria-label={t.common.public}
        />
    ) : (
        <LockIcon
            className="size-3 shrink-0 opacity-60"
            aria-label={t.common.private}
        />
    );
};

/** Picks one existing setup, by name. */
export const SetupPicker = ({
    setups,
    value,
    onChange,
    invalid,
    inputRef,
}: SetupPickerProps) => {
    const { t } = useI18n();
    const label = value?.label ?? "";
    const [query, setQuery] = useState(label);
    useEffect(() => {
        if (label) setQuery(label);
    }, [label]);

    return (
        <Combobox
            autoHighlight
            items={setups}
            value={value}
            onValueChange={(next: Setup | null, details) => {
                // Base UI clears the selection on Escape: keep it.
                if (details.reason !== "escape-key") onChange(next);
            }}
            inputValue={query}
            onInputValueChange={(next, details) =>
                setQuery(details.reason === "escape-key" ? label : next)
            }
            itemToStringLabel={(setup: Setup) => setup.label}
            isItemEqualToValue={(a: Setup, b: Setup) => a.id === b.id}
        >
            <ComboboxInput
                ref={inputRef}
                className="w-full"
                placeholder={t.blocks.pickRecipe}
                aria-invalid={invalid}
                onKeyDown={preventSubmitOnEnter}
            />
            <ComboboxContent>
                <ComboboxEmpty>{t.blocks.noRecipe}</ComboboxEmpty>
                <ComboboxList>
                    {(setup: Setup) => (
                        <ComboboxItem key={setup.id} value={setup}>
                            <VisibilityIcon setup={setup} />
                            <span className="flex-1">{setup.label}</span>
                            <span className="text-xs text-muted-foreground">
                                {formatDuration(totalDuration(setup))}
                            </span>
                        </ComboboxItem>
                    )}
                </ComboboxList>
            </ComboboxContent>
        </Combobox>
    );
};
