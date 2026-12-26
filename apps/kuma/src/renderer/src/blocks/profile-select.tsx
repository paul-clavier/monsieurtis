import { useApi } from "#/api";
import {
    PROVIDER_NAMES,
    providerOf,
    PROVIDERS,
    serverModel,
} from "#shared/models";
import type { AppState } from "#shared/types";
import { Button } from "@monsieurtis/ui/components/button";
import {
    Command,
    CommandEmpty,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
} from "@monsieurtis/ui/components/command";
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@monsieurtis/ui/components/popover";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@monsieurtis/ui/components/select";
import { cn } from "@monsieurtis/ui/lib/utils";
import { CheckIcon, ChevronDownIcon } from "lucide-react";
import { useState } from "react";

/** Without a box, for the bar under a message. */
export const QUIET =
    "border-transparent bg-transparent px-2 font-normal text-muted-foreground hover:bg-accent hover:text-foreground dark:bg-transparent dark:hover:bg-accent";

export const ProfileSelect = ({
    value,
    onChange,
    quiet = false,
}: {
    quiet?: boolean;
    value: string;
    onChange: (id: string) => void;
}) => {
    const { data: profiles = [] } = useApi("listProfiles");
    return (
        <Select value={value} onValueChange={onChange}>
            <SelectTrigger
                size="sm"
                className={cn("max-w-52", quiet && QUIET)}
                aria-label="Profile"
            >
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                {profiles.map((profile) => (
                    <SelectItem key={profile.id} value={profile.id}>
                        {profile.name}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
};

/** Whether the account this model needs is signed in to. */
export const isUsable = (
    state: AppState | undefined,
    model: string | null,
    remote = false,
) =>
    state !== undefined &&
    state.accounts[remote ? "openrouter" : providerOf(model ?? state.model)]
        .status === "ready";

export const ModelSelect = ({
    value,
    onChange,
    quiet = false,
    remote = false,
}: {
    quiet?: boolean;
    /** Only the models the server has. */
    remote?: boolean;
    /** `null`: the default model of the settings. */
    value: string | null;
    onChange: (model: string) => void;
}) => {
    const { data: state } = useApi("getState");
    const { data: models = [] } = useApi("listModels");
    const [open, setOpen] = useState(false);
    const chosen = value ?? state?.model ?? null;
    const current = (remote ? serverModel(chosen) : chosen) ?? "";
    const pick = (model: string) => {
        setOpen(false);
        onChange(model);
    };
    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    aria-label="Model"
                    aria-expanded={open}
                    className={cn(
                        "max-w-52 min-w-0 shrink font-normal",
                        quiet && QUIET,
                    )}
                >
                    <span className="truncate">
                        {models.find((m) => m.id === current)?.name ?? current}
                    </span>
                    <ChevronDownIcon className="opacity-50" />
                </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-80 p-0">
                <Command
                    defaultValue={current}
                    // All the words, in any order.
                    filter={(id, search, keywords) => {
                        const text = [id, ...(keywords ?? [])]
                            .join(" ")
                            .toLowerCase();
                        return search
                            .toLowerCase()
                            .split(/\s+/)
                            .every((word) => text.includes(word))
                            ? 1
                            : 0;
                    }}
                >
                    <CommandInput placeholder="Search models" />
                    <CommandList>
                        <CommandEmpty>No results</CommandEmpty>
                        {PROVIDERS.filter(
                            (provider) => !remote || provider === "openrouter",
                        ).map((provider) => {
                            const own = models.filter(
                                (m) => providerOf(m.id) === provider,
                            );
                            return (
                                own.length > 0 && (
                                    <CommandGroup
                                        key={provider}
                                        heading={PROVIDER_NAMES[provider]}
                                    >
                                        {own.map(({ id, name }) => (
                                            <CommandItem
                                                key={id}
                                                value={id}
                                                keywords={[name]}
                                                onSelect={() => pick(id)}
                                            >
                                                <span className="min-w-0 flex-1 truncate">
                                                    {name}
                                                </span>
                                                {id === current && (
                                                    <CheckIcon />
                                                )}
                                            </CommandItem>
                                        ))}
                                    </CommandGroup>
                                )
                            );
                        })}
                    </CommandList>
                </Command>
            </PopoverContent>
        </Popover>
    );
};
