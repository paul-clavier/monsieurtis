import { formatDuration } from "@/utils/format";
import type {
    Setup,
    SetupVisibility,
} from "@monsieurtis/linlin-interfaces/domain/setup.entity";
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
import { Tabs, TabsList, TabsTrigger } from "@monsieurtis/ui/components/tabs";
import { GlobeIcon, LockIcon } from "lucide-react";
import { useState } from "react";

interface SubSetupPickerProps {
    id?: string;
    /** Public setups (anyone's, including yours). */
    publicSetups: Setup[];
    /** Your private setups. */
    privateSetups: Setup[];
    value: string[];
    onChange: (value: string[]) => void;
}

const VisibilityIcon = ({ setup }: { setup: Setup }) =>
    setup.isPublic ? (
        <GlobeIcon className="size-3 opacity-60" aria-label="Public" />
    ) : (
        <LockIcon className="size-3 opacity-60" aria-label="Private" />
    );

/**
 * Pick existing setups to build from. Public and private setups are browsed
 * separately (one tab each); the selection spans both.
 */
export const SubSetupPicker = ({
    id,
    publicSetups,
    privateSetups,
    value,
    onChange,
}: SubSetupPickerProps) => {
    const anchor = useComboboxAnchor();
    const [tab, setTab] = useState<SetupVisibility>("public");
    const all = [...publicSetups, ...privateSetups];
    const selected = all.filter((setup) => value.includes(setup.id));
    const items = tab === "public" ? publicSetups : privateSetups;
    // Keep the selection from the other tab while browsing this one.
    const hidden = selected.filter((setup) => !items.includes(setup));

    return (
        <div className="flex flex-col gap-2">
            <Tabs
                value={tab}
                onValueChange={(next) => setTab(next as SetupVisibility)}
            >
                <TabsList>
                    <TabsTrigger value="public">
                        <GlobeIcon />
                        Public
                        <span className="text-muted-foreground">
                            {publicSetups.length}
                        </span>
                    </TabsTrigger>
                    <TabsTrigger value="private">
                        <LockIcon />
                        My private setups
                        <span className="text-muted-foreground">
                            {privateSetups.length}
                        </span>
                    </TabsTrigger>
                </TabsList>
            </Tabs>
            <Combobox
                multiple
                items={items}
                value={selected}
                onValueChange={(next: Setup[]) =>
                    onChange(
                        [
                            ...hidden,
                            ...next.filter((setup) => !hidden.includes(setup)),
                        ].map((setup) => setup.id),
                    )
                }
                itemToStringLabel={(setup: Setup) => setup.label}
                isItemEqualToValue={(a: Setup, b: Setup) => a.id === b.id}
            >
                <ComboboxChips ref={anchor}>
                    <ComboboxValue>
                        {(values: Setup[]) =>
                            values.map((setup) => (
                                <ComboboxChip key={setup.id}>
                                    <VisibilityIcon setup={setup} />
                                    {setup.label}
                                </ComboboxChip>
                            ))
                        }
                    </ComboboxValue>
                    <ComboboxChipsInput
                        id={id}
                        placeholder={
                            selected.length
                                ? ""
                                : tab === "public"
                                  ? "Pick public sauces, doughs, garnishes…"
                                  : "Pick from your private setups…"
                        }
                    />
                </ComboboxChips>
                <ComboboxContent anchor={anchor}>
                    <ComboboxEmpty>
                        {tab === "public"
                            ? "No public setup with that name."
                            : "No private setup of yours with that name."}
                    </ComboboxEmpty>
                    <ComboboxList>
                        {(setup: Setup) => (
                            <ComboboxItem key={setup.id} value={setup}>
                                <span className="flex-1">{setup.label}</span>
                                <span className="text-xs text-muted-foreground">
                                    {formatDuration(setup.time)}
                                </span>
                            </ComboboxItem>
                        )}
                    </ComboboxList>
                </ComboboxContent>
            </Combobox>
        </div>
    );
};
