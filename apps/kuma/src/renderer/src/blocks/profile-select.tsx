import { useApi } from "#/api";
import {
    AUTO_PROFILE,
    DEFAULT_PROFILE,
    isBuiltIn,
    LIGHT_PROFILE,
} from "#shared/mentions";
import type { Provider } from "#shared/models";
import { PROVIDER_NAMES, providerOf, PROVIDERS } from "#shared/models";
import type { AppState, Profile } from "#shared/types";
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
    SelectSeparator,
    SelectTrigger,
    SelectValue,
} from "@monsieurtis/ui/components/select";
import { cn } from "@monsieurtis/ui/lib/utils";
import type { LucideIcon } from "lucide-react";
import {
    CheckIcon,
    ChevronDownIcon,
    FeatherIcon,
    PawPrintIcon,
    ZapIcon,
} from "lucide-react";
import { useState } from "react";

/** Without a box, for the bar under a message. */
export const QUIET =
    "border-transparent bg-transparent px-2 font-normal text-muted-foreground hover:bg-accent hover:text-foreground dark:bg-transparent dark:hover:bg-accent";

/** The sign of a profile Kuma comes with. The user's own have none. */
export const profileIcon = (id: string): LucideIcon | undefined =>
    ({
        [DEFAULT_PROFILE]: PawPrintIcon,
        [LIGHT_PROFILE]: FeatherIcon,
        [AUTO_PROFILE]: ZapIcon,
    })[id];

const ProfileItem = ({ id, name }: Pick<Profile, "id" | "name">) => {
    const Icon = profileIcon(id);
    return (
        <SelectItem value={id}>
            {Icon && <Icon />}
            {name}
        </SelectItem>
    );
};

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
    const own = profiles.filter((p) => !isBuiltIn(p.id));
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
                {profiles
                    .filter((p) => isBuiltIn(p.id))
                    .map((profile) => (
                        <ProfileItem key={profile.id} {...profile} />
                    ))}
                {own.length > 0 && <SelectSeparator />}
                {own.map((profile) => (
                    <ProfileItem key={profile.id} {...profile} />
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
    (remote
        ? state.remote.providers.includes(
              providerOf(model ?? state.remote.model),
          )
        : state.accounts[providerOf(model ?? state.model)].status === "ready");

/** Why some of the user's models aren't there. */
const NotRemote = ({ state }: { state: AppState }) => {
    const missing = PROVIDERS.filter(
        (provider) =>
            state.accounts[provider].status === "ready" &&
            !state.remote.providers.includes(provider),
    );
    if (missing.length === 0) return null;
    const waiting = missing.filter((p) => p !== "claude");
    return (
        <p className="border-t px-3 py-2 text-xs text-muted-foreground">
            {[
                waiting.length > 0 &&
                    `${waiting.map((p) => PROVIDER_NAMES[p]).join(" and ")}: ${state.remote.outdated ? "once Remote is updated" : "connect it in Settings, under Remote"}.`,
                missing.includes("claude") &&
                    "Claude Code: only on this computer.",
            ]
                .filter(Boolean)
                .join(" ")}
        </p>
    );
};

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
    const current =
        value ?? (remote ? state?.remote.model : state?.model) ?? "";
    const offered = (provider: Provider) =>
        !remote || (state?.remote.providers.includes(provider) ?? false);
    const pick = (model: string) => {
        setOpen(false);
        onChange(model);
    };
    return (
        // Modal: a dialog under it would keep the wheel from scrolling the list.
        <Popover modal open={open} onOpenChange={setOpen}>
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
                    {/* All the room there is, less the search field. */}
                    <CommandList className="max-h-[min(40rem,calc(var(--radix-popover-content-available-height,20rem)-4rem))] scroll-pt-9">
                        <CommandEmpty>No results</CommandEmpty>
                        {PROVIDERS.filter(offered).map((provider) => {
                            const own = models.filter(
                                (m) => providerOf(m.id) === provider,
                            );
                            return (
                                own.length > 0 && (
                                    <CommandGroup
                                        key={provider}
                                        heading={PROVIDER_NAMES[provider]}
                                        // The name stays while its models scroll.
                                        className="overflow-visible not-first:border-t **:[[cmdk-group-heading]]:sticky **:[[cmdk-group-heading]]:top-0 **:[[cmdk-group-heading]]:z-10 **:[[cmdk-group-heading]]:bg-popover"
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
                    {remote && state && <NotRemote state={state} />}
                </Command>
            </PopoverContent>
        </Popover>
    );
};
