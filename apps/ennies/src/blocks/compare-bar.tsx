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
import { Toggle } from "@monsieurtis/ui/components/toggle";
import {
    ToggleGroup,
    ToggleGroupItem,
} from "@monsieurtis/ui/components/toggle-group";
import type { LucideIcon } from "lucide-react";
import {
    ArrowRightIcon,
    CheckIcon,
    ChevronDownIcon,
    Columns2Icon,
    FileTextIcon,
    GitPullRequestIcon,
    Rows2Icon,
    ScaleIcon,
    ScrollTextIcon,
    XIcon,
} from "lucide-react";
import { useState } from "react";
import type { Subject } from "../domain/comparison.ts";
import type { Amendment } from "../domain/dossier.entity.ts";
import type { View } from "./article-diff.tsx";
import { FateBadge } from "./components/status.tsx";

export interface Option {
    value: string;
    label: string;
}

const Side = ({
    label,
    value,
    options,
    onChange,
}: {
    label: string;
    value: string;
    options: Option[];
    onChange: (value: string) => void;
}) => (
    <Select
        value={value}
        onValueChange={onChange}
        // Shown all the same: it says what is compared.
        disabled={options.length < 2}
    >
        <SelectTrigger
            size="sm"
            aria-label={label}
            className="min-w-0 bg-background"
        >
            <span className="flex min-w-0 items-center gap-1.5">
                <span className="text-muted-foreground">{label}</span>
                <span className="truncate font-medium">
                    <SelectValue />
                </span>
            </span>
        </SelectTrigger>
        <SelectContent position="popper" align="start">
            {options.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                    {o.label}
                </SelectItem>
            ))}
        </SelectContent>
    </Select>
);

const Choice = <T extends string>({
    label,
    value,
    options,
    onChange,
    iconOnly,
}: {
    label: string;
    value: T;
    iconOnly?: boolean;
    options: { value: T; label: string; icon: LucideIcon }[];
    onChange: (value: T) => void;
}) => (
    <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        value={value}
        aria-label={label}
        onValueChange={(next) => next && onChange(next as T)}
        className="bg-background"
    >
        {options.map(({ value: option, label: name, icon: Icon }) => (
            <ToggleGroupItem
                key={option}
                value={option}
                aria-label={name}
                title={name}
                className="gap-1.5 text-muted-foreground data-[state=on]:bg-accent data-[state=on]:text-foreground"
            >
                <Icon />
                <span className={iconOnly ? "sr-only" : ""}>{name}</span>
            </ToggleGroupItem>
        ))}
    </ToggleGroup>
);

const SHOWN = 60;
/** More would take long to apply, and longer to read. */
const MAX_CHOSEN = 100;

const AmendmentPicker = ({
    amendments,
    chosen,
    onChange,
}: {
    amendments: Amendment[];
    chosen: string[];
    onChange: (ids: string[]) => void;
}) => {
    const [search, setSearch] = useState("");
    const usable = amendments.filter((a) => a.file !== null && !a.amends);
    const words = search.toLowerCase();
    const found = usable.filter((a) =>
        `${a.number} ${a.author} ${a.articleTitle} ${a.fate}`
            .toLowerCase()
            .includes(words),
    );
    // The chosen ones first, or they would be lost among thousands.
    const shown = [
        ...found.filter((a) => chosen.includes(a.id)),
        ...found.filter((a) => !chosen.includes(a.id)),
    ].slice(0, SHOWN);
    if (!usable.length) return null;
    const adopted = usable.filter((a) => a.fate === "Adopté").map((a) => a.id);
    return (
        <Popover>
            <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className="font-normal">
                    <GitPullRequestIcon className="text-muted-foreground" />
                    Amendements
                    {chosen.length > 0 && (
                        <span className="rounded-sm bg-primary px-1.5 text-xs text-primary-foreground tabular-nums">
                            {chosen.length}
                        </span>
                    )}
                    <ChevronDownIcon className="opacity-50" />
                </Button>
            </PopoverTrigger>
            <PopoverContent
                align="start"
                className="w-[min(26rem,calc(100vw-2rem))] p-0"
            >
                <Command shouldFilter={false}>
                    <CommandInput
                        value={search}
                        onValueChange={setSearch}
                        placeholder="Numéro, auteur, article"
                    />
                    <CommandList>
                        <CommandEmpty>Aucun résultat</CommandEmpty>
                        <CommandGroup>
                            {shown.map((a) => {
                                const on = chosen.includes(a.id);
                                return (
                                    <CommandItem
                                        key={a.id}
                                        value={a.id}
                                        onSelect={() =>
                                            onChange(
                                                on
                                                    ? chosen.filter(
                                                          (id) => id !== a.id,
                                                      )
                                                    : [...chosen, a.id],
                                            )
                                        }
                                    >
                                        <CheckIcon
                                            className={
                                                on
                                                    ? "text-primary"
                                                    : "opacity-0"
                                            }
                                        />
                                        <span className="w-16 shrink-0 font-mono text-xs">
                                            {a.number.replace(" (Rect)", " r.")}
                                        </span>
                                        <span className="truncate">
                                            {a.author}
                                        </span>
                                        <span className="ml-auto">
                                            <FateBadge fate={a.fate} />
                                        </span>
                                    </CommandItem>
                                );
                            })}
                        </CommandGroup>
                    </CommandList>
                </Command>
                <div className="flex gap-1 border-t p-1">
                    <Button
                        variant="ghost"
                        size="sm"
                        disabled={
                            !adopted.length || adopted.length > MAX_CHOSEN
                        }
                        onClick={() => onChange(adopted)}
                    >
                        Tous les adoptés
                    </Button>
                    <Button
                        variant="ghost"
                        size="sm"
                        disabled={!chosen.length}
                        onClick={() => onChange([])}
                        className="ml-auto"
                    >
                        <XIcon />
                        Effacer
                    </Button>
                </div>
            </PopoverContent>
        </Popover>
    );
};

export const CompareBar = (props: {
    subject: Subject;
    subjects: { value: Subject; label: string }[];
    onSubject: (subject: Subject) => void;
    /** What the version is compared to, if there is anything before it. */
    before: string | undefined;
    befores: Option[];
    onBefore: (value: string) => void;
    after: string;
    afters: Option[];
    onAfter: (value: string) => void;
    amendments: Amendment[];
    chosen: string[];
    onChosen: (ids: string[]) => void;
    /** Only what the chosen amendments change, or null if it can't be asked. */
    alone: boolean | null;
    onAlone: (alone: boolean) => void;
    /** Null when there is nothing to compare. */
    view: View | null;
    onView: (view: View) => void;
}) => (
    <div className="flex items-start gap-2 rounded-md border bg-muted p-2 max-lg:flex-wrap">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
            <Choice<Subject>
                label="Texte"
                value={props.subject}
                onChange={props.onSubject}
                options={props.subjects.map((s) => ({
                    ...s,
                    icon: s.value === "loi" ? ScaleIcon : ScrollTextIcon,
                }))}
            />
            {props.before !== undefined && (
                <>
                    <Side
                        label="Avant"
                        value={props.before}
                        options={props.befores}
                        onChange={props.onBefore}
                    />
                    <ArrowRightIcon className="size-4 text-muted-foreground" />
                </>
            )}
            <Side
                label={props.before === undefined ? "Version" : "Après"}
                value={props.after}
                options={props.afters}
                onChange={props.onAfter}
            />
            <AmendmentPicker
                amendments={props.amendments}
                chosen={props.chosen}
                onChange={props.onChosen}
            />
            {props.alone !== null && (
                <Toggle
                    variant="outline"
                    size="sm"
                    pressed={props.alone}
                    onPressedChange={props.onAlone}
                    className="bg-background text-muted-foreground data-[state=on]:bg-accent data-[state=on]:text-foreground"
                >
                    Amendements seuls
                </Toggle>
            )}
        </div>
        {props.view && (
            <div className="ml-auto">
                <Choice<View>
                    iconOnly
                    label="Affichage"
                    value={props.view}
                    onChange={props.onView}
                    options={[
                        { value: "unifie", label: "Unifié", icon: Rows2Icon },
                        {
                            value: "cote",
                            label: "Côte à côte",
                            icon: Columns2Icon,
                        },
                        {
                            value: "texte",
                            label: "Texte final",
                            icon: FileTextIcon,
                        },
                    ]}
                />
            </div>
        )}
    </div>
);
