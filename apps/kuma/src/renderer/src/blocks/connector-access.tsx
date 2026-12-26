import { useApi } from "#/api";
import { repositoryName, setPackage, toolMode } from "#shared/access";
import type {
    Connector,
    ConnectorGrant,
    ConnectorTool,
    RepositoryAccess,
    ToolAccess,
    ToolMode,
} from "#shared/types";
import { Button } from "@monsieurtis/ui/components/button";
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from "@monsieurtis/ui/components/collapsible";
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
import { Switch } from "@monsieurtis/ui/components/switch";
import {
    ToggleGroup,
    ToggleGroupItem,
} from "@monsieurtis/ui/components/toggle-group";
import { cn } from "@monsieurtis/ui/lib/utils";
import { ChevronRightIcon, PlusIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useState } from "react";
import { ConnectorMark } from "./connector-mark";
import { RowDelete } from "./rows";

const MODES: [ToolMode, string][] = [
    ["off", "Off"],
    ["ask", "Ask"],
    ["on", "On"],
];

const PACKAGES: [ToolAccess, string][] = [
    ["read", "Read"],
    ["write", "Write"],
];

/** One choice among a few, side by side. `null`: none of them. */
const Choice = <TValue extends string>({
    label,
    options,
    value,
    disabled,
    onChange,
}: {
    label: string;
    options: [TValue, string][];
    value: TValue | null;
    disabled: boolean;
    onChange: (value: TValue) => void;
}) => (
    <ToggleGroup
        type="single"
        size="sm"
        spacing={0.5}
        className="shrink-0 rounded-md bg-muted p-0.5"
        aria-label={label}
        disabled={disabled}
        value={value ?? ""}
        // Clicking the chosen one again changes nothing.
        onValueChange={(next) => next && onChange(next as TValue)}
    >
        {options.map(([option, name]) => (
            <ToggleGroupItem
                key={option}
                value={option}
                className="h-6 rounded-sm px-2.5 text-xs text-muted-foreground hover:bg-transparent hover:text-foreground data-[state=on]:bg-raised data-[state=on]:text-foreground data-[state=on]:shadow-sm"
            >
                {name}
            </ToggleGroupItem>
        ))}
    </ToggleGroup>
);

/** What a connector may do in a profile: Read, Write, and each tool of them. */
export const ConnectorAccess = ({
    connector,
    grant,
    neverAsks,
    onChange,
}: {
    connector: Connector;
    grant: ConnectorGrant;
    /** In Auto, what would be asked is allowed. */
    neverAsks: boolean;
    onChange: (grant: ConnectorGrant) => void;
}) => {
    const modes = neverAsks ? MODES.filter(([m]) => m !== "ask") : MODES;
    const modeOfTool = (name: string): ToolMode => {
        const mode = toolMode(grant, connector, name);
        return neverAsks && mode === "ask" ? "on" : mode;
    };
    const packages = PACKAGES.map(([access, label]) => {
        const tools = connector.tools.filter((t) => t.access === access);
        const given = new Set(tools.map((t) => modeOfTool(t.name)));
        return {
            access,
            label,
            tools,
            mode: given.size === 1 ? [...given][0]! : null,
        };
    }).filter((p) => p.tools.length > 0);
    const modeName = (mode: ToolMode | null) =>
        MODES.find(([m]) => m === mode)?.[1] ?? "Mixed";
    const limit = grant.repositories && Object.keys(grant.repositories).length;

    return (
        <Collapsible role="listitem">
            <div className="flex min-h-12 items-center gap-3 px-4 hover:bg-accent/50">
                <CollapsibleTrigger className="group flex min-w-0 flex-1 items-center gap-2 self-stretch rounded-sm text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <Chevron />
                    <ConnectorMark connector={connector} />
                    <span className="shrink-0 font-medium">
                        {connector.name}
                    </span>
                    <span className="flex-1 truncate text-xs text-muted-foreground">
                        {connector.account}
                    </span>
                    {grant.enabled && (
                        <span className="shrink-0 text-xs text-muted-foreground">
                            {[
                                ...packages.map(
                                    (p) => `${p.label}: ${modeName(p.mode)}`,
                                ),
                                ...(limit === undefined
                                    ? []
                                    : [
                                          `${limit} ${limit === 1 ? "repository" : "repositories"}`,
                                      ]),
                            ].join(" · ")}
                        </span>
                    )}
                </CollapsibleTrigger>
                <Switch
                    aria-label={connector.name}
                    checked={grant.enabled}
                    onCheckedChange={(enabled) =>
                        onChange({ ...grant, enabled })
                    }
                />
            </div>
            <CollapsibleContent className="border-t bg-muted/50 py-1">
                {packages.length === 0 && (
                    <p className="py-2 pr-4 pl-10 text-xs text-muted-foreground">
                        Its tools show once it is connected.
                    </p>
                )}
                {packages.map(({ access, label, tools, mode }) => (
                    <Package
                        key={access}
                        label={label}
                        tools={tools}
                        choice={
                            <Choice
                                label={`${connector.name}: ${label}`}
                                options={modes}
                                value={mode}
                                disabled={!grant.enabled}
                                onChange={(next) =>
                                    onChange(
                                        setPackage(
                                            grant,
                                            connector,
                                            access,
                                            next,
                                        ),
                                    )
                                }
                            />
                        }
                    >
                        {tools.map((tool) => (
                            <Line
                                key={tool.name}
                                className="pl-16"
                                label={tool.label}
                                detail={tool.description}
                            >
                                <Choice
                                    label={tool.label}
                                    options={modes}
                                    value={modeOfTool(tool.name)}
                                    disabled={!grant.enabled}
                                    onChange={(next) =>
                                        onChange({
                                            ...grant,
                                            tools: {
                                                ...grant.tools,
                                                [tool.name]: next,
                                            },
                                        })
                                    }
                                />
                            </Line>
                        ))}
                    </Package>
                ))}
                {connector.kind === "github" && (
                    <Repositories
                        connectorId={connector.id}
                        grant={grant}
                        onChange={onChange}
                    />
                )}
            </CollapsibleContent>
        </Collapsible>
    );
};

const Chevron = () => (
    <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-90" />
);

const Line = ({
    label,
    detail,
    className,
    children,
}: {
    label: string;
    detail?: string;
    className?: string;
    children: ReactNode;
}) => (
    <div
        className={cn(
            "flex min-h-10 items-center gap-3 py-1.5 pr-4 pl-10",
            className,
        )}
    >
        <div className="min-w-0 flex-1">
            <div className="truncate text-sm">{label}</div>
            {detail && (
                <div
                    className="truncate text-xs text-muted-foreground"
                    title={detail}
                >
                    {detail}
                </div>
            )}
        </div>
        {children}
    </div>
);

/** Read or Write. A package of one tool has nothing more to open. */
const Package = ({
    label,
    tools,
    choice,
    children,
}: {
    label: string;
    tools: ConnectorTool[];
    choice: ReactNode;
    children: ReactNode;
}) => {
    const names = tools.map((t) => t.label).join(", ");
    if (tools.length === 1)
        return (
            <Line label={label} detail={names}>
                {choice}
            </Line>
        );
    return (
        <Collapsible>
            <div className="flex min-h-10 items-center gap-3 py-1.5 pr-4 pl-4">
                <CollapsibleTrigger className="group flex min-w-0 flex-1 items-center gap-2 rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <Chevron />
                    <span className="min-w-0 flex-1">
                        <span className="block text-sm">{label}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                            {names}
                        </span>
                    </span>
                </CollapsibleTrigger>
                {choice}
            </div>
            <CollapsibleContent>{children}</CollapsibleContent>
        </Collapsible>
    );
};

const Repositories = ({
    connectorId,
    grant,
    onChange,
}: {
    connectorId: string;
    grant: ConnectorGrant;
    onChange: (grant: ConnectorGrant) => void;
}) => {
    const { repositories } = grant;
    const set = (next: Record<string, RepositoryAccess> | undefined) =>
        onChange({ ...grant, repositories: next });
    const disabled = !grant.enabled;
    return (
        <div className="mt-1 border-t pt-1">
            <Line
                label="Repositories"
                detail={
                    repositories
                        ? "It reaches these ones only"
                        : "It reaches all those of the account"
                }
            >
                <Choice
                    label="Repositories"
                    options={[
                        ["all", "All"],
                        ["some", "Only some"],
                    ]}
                    value={repositories ? "some" : "all"}
                    disabled={disabled}
                    onChange={(which) =>
                        set(which === "all" ? undefined : (repositories ?? {}))
                    }
                />
            </Line>
            {repositories && (
                <>
                    {Object.entries(repositories).map(([name, access]) => (
                        <Line key={name} className="py-0.5 pl-16" label={name}>
                            <Choice
                                label={name}
                                options={[
                                    ["read", "Read"],
                                    ["write", "Read and write"],
                                ]}
                                value={access}
                                disabled={disabled}
                                onChange={(next) =>
                                    set({ ...repositories, [name]: next })
                                }
                            />
                            <RowDelete
                                label={`Remove ${name}`}
                                onClick={() => {
                                    const { [name]: _, ...rest } = repositories;
                                    set(rest);
                                }}
                            />
                        </Line>
                    ))}
                    <div className="py-1.5 pl-16">
                        <AddRepository
                            connectorId={connectorId}
                            disabled={disabled}
                            chosen={Object.keys(repositories)}
                            onAdd={(name) =>
                                set({ ...repositories, [name]: "read" })
                            }
                        />
                    </div>
                </>
            )}
        </div>
    );
};

/** Picks one of the account's, or takes any other by its name or address. */
const AddRepository = ({
    connectorId,
    chosen,
    disabled,
    onAdd,
}: {
    connectorId: string;
    chosen: string[];
    disabled: boolean;
    onAdd: (name: string) => void;
}) => {
    const [open, setOpen] = useState(false);
    const [text, setText] = useState("");
    const {
        data = [],
        isPending,
        error,
    } = useApi("listRepositories", connectorId);
    const typed = repositoryName(text);
    const names = [
        ...new Set([
            ...data.filter((n) => n.includes((typed ?? text).toLowerCase())),
            ...(typed ? [typed] : []),
        ]),
    ]
        .filter((name) => !chosen.includes(name))
        .slice(0, 50);
    return (
        <Popover
            open={open}
            onOpenChange={(next) => {
                setOpen(next);
                setText("");
            }}
        >
            <PopoverTrigger asChild>
                <Button size="sm" variant="outline" disabled={disabled}>
                    <PlusIcon /> Add repository
                </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-80 p-0">
                <Command shouldFilter={false}>
                    <CommandInput
                        placeholder="Name or address"
                        value={text}
                        onValueChange={setText}
                    />
                    <CommandList>
                        <CommandEmpty>
                            {isPending
                                ? "Loading…"
                                : error
                                  ? "GitHub can't be reached. Type owner/name."
                                  : "Type owner/name"}
                        </CommandEmpty>
                        {names.length > 0 && (
                            <CommandGroup>
                                {names.map((name) => (
                                    <CommandItem
                                        key={name}
                                        value={name}
                                        onSelect={() => {
                                            onAdd(name);
                                            setText("");
                                        }}
                                    >
                                        <span className="truncate">{name}</span>
                                    </CommandItem>
                                ))}
                            </CommandGroup>
                        )}
                    </CommandList>
                </Command>
            </PopoverContent>
        </Popover>
    );
};
