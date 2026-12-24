import { useApi } from "#/api";
import {
    PROVIDER_NAMES,
    providerOf,
    PROVIDERS,
    serverModel,
} from "#shared/models";
import type { AppState } from "#shared/types";
import {
    Select,
    SelectContent,
    SelectGroup,
    SelectItem,
    SelectLabel,
    SelectTrigger,
    SelectValue,
} from "@monsieurtis/ui/components/select";
import { cn } from "@monsieurtis/ui/lib/utils";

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
    const chosen = value ?? state?.model ?? null;
    const current = (remote ? serverModel(chosen) : chosen) ?? "";
    const known = models.some((m) => m.id === current);
    return (
        <Select value={current} onValueChange={onChange}>
            <SelectTrigger
                size="sm"
                className={cn("max-w-52", quiet && QUIET)}
                aria-label="Model"
            >
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                {!known && current && (
                    <SelectItem value={current}>{current}</SelectItem>
                )}
                {PROVIDERS.filter(
                    (provider) => !remote || provider === "openrouter",
                ).map((provider) => {
                    const own = models.filter(
                        (m) => providerOf(m.id) === provider,
                    );
                    return (
                        own.length > 0 && (
                            <SelectGroup key={provider}>
                                <SelectLabel>
                                    {PROVIDER_NAMES[provider]}
                                </SelectLabel>
                                {own.map((model) => (
                                    <SelectItem key={model.id} value={model.id}>
                                        {model.name}
                                    </SelectItem>
                                ))}
                            </SelectGroup>
                        )
                    );
                })}
            </SelectContent>
        </Select>
    );
};
