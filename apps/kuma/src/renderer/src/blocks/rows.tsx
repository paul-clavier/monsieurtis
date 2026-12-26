import { Button } from "@monsieurtis/ui/components/button";
import {
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemGroup,
    ItemMedia,
    ItemTitle,
} from "@monsieurtis/ui/components/item";
import { Spinner } from "@monsieurtis/ui/components/spinner";
import { cn } from "@monsieurtis/ui/lib/utils";
import type { LucideIcon } from "lucide-react";
import { ChevronDownIcon, PlusIcon, Trash2Icon } from "lucide-react";
import type { ReactNode } from "react";
import { Children } from "react";

/** A titled part of a page. `action` is usually an `AddButton`. */
export const Section = ({
    title,
    action,
    children,
}: {
    title: string;
    action?: ReactNode;
    children: ReactNode;
}) => (
    <section className="flex flex-col gap-3">
        <div className="flex min-h-8 items-center justify-between gap-4">
            <h2 className="text-base font-semibold">{title}</h2>
            {action}
        </div>
        {children}
    </section>
);

export const AddButton = ({
    children,
    onClick,
}: {
    children: ReactNode;
    onClick: () => void;
}) => (
    <Button size="sm" variant="outline" onClick={onClick}>
        <PlusIcon /> {children}
    </Button>
);

/** One card holding every `Row`. `empty` is shown when there is none. */
export const Rows = ({
    empty,
    children,
}: {
    empty?: string;
    children: ReactNode;
}) => {
    if (Children.toArray(children).length === 0)
        return empty ? (
            <div className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
                {empty}
            </div>
        ) : null;
    return (
        <ItemGroup className="overflow-hidden rounded-lg border bg-card *:not-last:border-b">
            {children}
        </ItemGroup>
    );
};

/** One thing of a list. Its actions are the children, the red one last. */
export const Row = ({
    icon,
    name,
    status,
    detail,
    onOpen,
    expanded,
    children,
}: {
    /** A `Mark`, or nothing. */
    icon?: ReactNode;
    name: string;
    /** A `Status`, next to the name. */
    status?: ReactNode;
    detail?: ReactNode;
    /** Makes the whole row open it. */
    onOpen?: () => void;
    /** Whether what `onOpen` shows under the row is there. */
    expanded?: boolean;
    children?: ReactNode;
}) => (
    <Item
        role="listitem"
        size="sm"
        className={cn(
            "relative min-h-12 flex-nowrap rounded-none border-0 border-border py-2",
            onOpen && "hover:bg-accent/50",
        )}
    >
        {icon && (
            <ItemMedia className="translate-y-0! self-center!">
                {icon}
            </ItemMedia>
        )}
        <ItemContent className="min-w-0 gap-0.5">
            <ItemTitle className="w-full min-w-0 gap-2.5">
                {onOpen ? (
                    <button
                        type="button"
                        aria-expanded={expanded}
                        className="truncate rounded-sm text-left outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
                        onClick={onOpen}
                    >
                        {name}
                    </button>
                ) : (
                    <span className="truncate">{name}</span>
                )}
                {status}
            </ItemTitle>
            {detail && (
                <ItemDescription className="block truncate text-xs">
                    {detail}
                </ItemDescription>
            )}
        </ItemContent>
        {expanded !== undefined && (
            <ChevronDownIcon
                aria-hidden
                className={cn(
                    "size-4 shrink-0 text-muted-foreground transition-transform",
                    expanded && "rotate-180",
                )}
            />
        )}
        {children && (
            // Over the button that covers the row.
            <ItemActions className="relative z-1 shrink-0 gap-1">
                {children}
            </ItemActions>
        )}
    </Item>
);

/** An icon button at the end of a `Row`. */
export const RowAction = ({
    label,
    icon: Icon,
    onClick,
}: {
    label: string;
    icon: LucideIcon;
    onClick: () => void;
}) => (
    <Button
        size="icon-sm"
        variant="ghost"
        className="text-muted-foreground"
        aria-label={label}
        title={label}
        onClick={onClick}
    >
        <Icon />
    </Button>
);

/** The red one: always the last of its `Row`. */
export const RowDelete = ({
    label,
    disabled,
    onClick,
}: {
    label: string;
    disabled?: boolean;
    onClick: () => void;
}) => (
    <Button
        size="icon-sm"
        variant="ghost"
        className="text-destructive hover:bg-destructive/10 hover:text-destructive dark:hover:bg-destructive/15"
        aria-label={label}
        title={label}
        disabled={disabled}
        onClick={onClick}
    >
        <Trash2Icon />
    </Button>
);

/** The square in front of a name: an icon, or else its first letter. */
export const Mark = ({
    name,
    icon: Icon,
}: {
    name: string;
    icon?: LucideIcon;
}) => (
    <span
        aria-hidden
        className="flex size-8 shrink-0 items-center justify-center rounded-md bg-bubble text-sm font-semibold text-paw"
    >
        {Icon ? <Icon className="size-4" /> : name.charAt(0).toUpperCase()}
    </span>
);

const TONES = {
    ready: "bg-paw",
    off: "border border-muted-foreground",
    attention: "bg-attention",
    error: "bg-destructive",
};

/** A state in a word. `attention` is for what waits for the user. */
export const Status = ({
    tone,
    children,
}: {
    tone: keyof typeof TONES | "busy";
    children: ReactNode;
}) => (
    <span
        className={cn(
            "flex shrink-0 items-center gap-1.5 text-xs font-normal text-muted-foreground",
            tone === "attention" && "text-attention",
            tone === "error" && "text-destructive",
        )}
    >
        {tone === "busy" ? (
            <Spinner aria-hidden role="presentation" className="size-3" />
        ) : (
            <span className={cn("size-1.5 rounded-full", TONES[tone])} />
        )}
        {children}
    </span>
);

/** Something that can be connected, in a `Catalogue`. */
export const CatalogueTile = ({
    name,
    description,
    icon,
    busy = false,
    disabled = false,
    onConnect,
}: {
    name: string;
    description: string;
    icon?: LucideIcon;
    busy?: boolean;
    disabled?: boolean;
    onConnect: () => void;
}) => (
    <Item
        role="listitem"
        size="sm"
        className="flex-nowrap rounded-lg border-border bg-card px-3 py-2.5"
    >
        <Mark name={name} icon={icon} />
        <ItemContent className="min-w-0 gap-0">
            <ItemTitle>{name}</ItemTitle>
            <ItemDescription className="block truncate text-xs">
                <span title={description}>{description}</span>
            </ItemDescription>
        </ItemContent>
        <Button
            size="sm"
            variant="secondary"
            aria-label={`Connect ${name}`}
            disabled={disabled || busy}
            onClick={onConnect}
        >
            {busy && <Spinner />}
            Connect
        </Button>
    </Item>
);

export const Catalogue = ({
    title,
    children,
}: {
    title: string;
    children: ReactNode;
}) =>
    Children.toArray(children).length > 0 && (
        <div className="flex flex-col gap-2">
            <h3 className="text-xs font-medium text-muted-foreground">
                {title}
            </h3>
            <ItemGroup className="grid grid-cols-1 gap-2 lg:grid-cols-2">
                {children}
            </ItemGroup>
        </div>
    );
