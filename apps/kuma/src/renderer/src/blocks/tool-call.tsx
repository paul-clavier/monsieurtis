import { useApi } from "#/api";
import type { ToolBlock } from "#shared/conversation";
import { diffOfCall } from "#shared/diff";
import { Button } from "@monsieurtis/ui/components/button";
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from "@monsieurtis/ui/components/collapsible";
import { Spinner } from "@monsieurtis/ui/components/spinner";
import type { LucideIcon } from "lucide-react";
import {
    BrainIcon,
    ChevronRightIcon,
    FileCode2Icon,
    FileTextIcon,
    FolderSearchIcon,
    GlobeIcon,
    HistoryIcon,
    MessageCircleQuestionIcon,
    PencilIcon,
    PlugIcon,
    ScrollTextIcon,
    SearchIcon,
    SparklesIcon,
    SquareTerminalIcon,
    XIcon,
} from "lucide-react";
import { useMemo } from "react";
import { iconOf } from "./artefact-frame";
import { DiffView } from "./diff-view";
import { Mark } from "./rows";

const LABELS: Record<string, string> = {
    bash: "Terminal",
    read: "Read",
    write: "Write",
    edit: "Edit",
    grep: "Search",
    find: "Find files",
    ls: "List",
    skill: "Skill",
    remember: "Remember",
    forget: "Forget",
    browser_open: "Open page",
    browser_read: "Read page",
    browser_click: "Click",
    browser_type: "Type",
    artefact_save: "Artefact",
    artefact_read: "Read artefact",
    script_save: "Keep a script",
    script_read: "Read script",
    script_run: "Run script",
    session_search: "Search sessions",
    session_read: "Read session",
    // Its name in earlier sessions.
    create_tool: "Keep a script",
    run_tool: "Run script",
    ask_user: "Question",
    tool_search: "Search tools",
};

const ICONS: Record<string, LucideIcon> = {
    bash: SquareTerminalIcon,
    read: FileTextIcon,
    write: PencilIcon,
    edit: PencilIcon,
    grep: SearchIcon,
    find: FolderSearchIcon,
    ls: FolderSearchIcon,
    skill: SparklesIcon,
    remember: BrainIcon,
    forget: BrainIcon,
    browser_open: GlobeIcon,
    browser_read: GlobeIcon,
    browser_click: GlobeIcon,
    browser_type: GlobeIcon,
    artefact_save: FileCode2Icon,
    artefact_read: FileCode2Icon,
    script_save: ScrollTextIcon,
    script_read: ScrollTextIcon,
    script_run: ScrollTextIcon,
    session_search: HistoryIcon,
    session_read: HistoryIcon,
    create_tool: ScrollTextIcon,
    run_tool: ScrollTextIcon,
    ask_user: MessageCircleQuestionIcon,
    tool_search: SearchIcon,
};

/** What a call is about, in a few words. */
export const summaryOf = ({ args }: ToolBlock): string => {
    const value =
        args.command ??
        args.path ??
        args.question ??
        args.url ??
        args.pattern ??
        args.title ??
        args.label ??
        args.fact ??
        args.name ??
        (Array.isArray(args.args) ? args.args.join(" ") : undefined) ??
        Object.values(args).find((v) => typeof v === "string");
    return typeof value === "string" ? value : "";
};

export const labelOf = ({ name }: ToolBlock): string =>
    LABELS[name] ??
    name
        .replace(/^mcp__/, "")
        .replace("__", ": ")
        .replaceAll("_", " ");

const savedId = (tool: ToolBlock): string | null => {
    if (tool.name !== "artefact_save" || tool.status !== "done") return null;
    try {
        return (JSON.parse(tool.output) as { id: string }).id;
    } catch {
        return null;
    }
};

/** The artefacts that these calls made, to open them. */
export const SavedArtefacts = ({
    tools,
    onOpen,
}: {
    tools: ToolBlock[];
    onOpen: (id: string) => void;
}) => {
    const { data: artefacts = [] } = useApi("listArtefacts");
    const ids = new Set(tools.map(savedId));
    return artefacts
        .filter((a) => ids.has(a.id))
        .map((artefact) => (
            <Button
                key={artefact.id}
                variant="outline"
                className="h-auto max-w-full justify-start gap-3 self-start bg-card py-2 pr-5 pl-2 has-[>svg]:pl-2 dark:bg-card"
                onClick={() => onOpen(artefact.id)}
            >
                <Mark name={artefact.title} icon={iconOf(artefact)} />
                <span className="truncate">{artefact.title}</span>
            </Button>
        ));
};

export const LINE =
    "group -mx-2 flex w-[calc(100%+1rem)] items-center gap-2 rounded-md px-2 py-1 text-left text-sm text-muted-foreground outline-none hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring";

export const LineChevron = () => (
    <ChevronRightIcon className="ml-auto size-3.5 shrink-0 opacity-0 transition-[rotate,opacity] group-hover:opacity-100 group-focus-visible:opacity-100 group-data-[state=open]:rotate-90 group-data-[state=open]:opacity-100" />
);

export const ToolCall = ({ tool }: { tool: ToolBlock }) => {
    const Icon = ICONS[tool.name] ?? PlugIcon;
    return (
        <Collapsible>
            <CollapsibleTrigger className={LINE}>
                {tool.status === "done" ? (
                    <Icon
                        role="img"
                        aria-label="Done"
                        className="size-4 shrink-0"
                    />
                ) : tool.status === "error" ? (
                    <XIcon
                        role="img"
                        aria-label="Failed"
                        className="size-4 shrink-0 text-destructive"
                    />
                ) : (
                    <Spinner className="size-4 shrink-0" />
                )}
                <span className="shrink-0 font-medium text-foreground">
                    {labelOf(tool)}
                </span>
                <span className="truncate font-mono text-xs">
                    {summaryOf(tool)}
                </span>
                <LineChevron />
            </CollapsibleTrigger>
            <CollapsibleContent>
                <CallDetail tool={tool} />
            </CollapsibleContent>
        </Collapsible>
    );
};

const CallDetail = ({ tool }: { tool: ToolBlock }) => {
    const { name, args } = tool;
    const diff = useMemo(() => diffOfCall(name, args), [name, args]);
    if (diff !== null)
        return (
            <div className="mt-1.5 flex flex-col gap-2">
                <DiffView text={diff} className="max-h-80" />
                {tool.status === "error" && (
                    <pre className="selectable font-mono text-xs/relaxed whitespace-pre-wrap text-destructive">
                        {tool.output}
                    </pre>
                )}
            </div>
        );
    return (
        <div className="selectable mt-1.5 flex flex-col gap-3 rounded-lg bg-muted p-3 font-mono text-xs/relaxed">
            <pre className="max-h-60 overflow-auto whitespace-pre-wrap">
                {typeof tool.args.command === "string"
                    ? tool.args.command
                    : JSON.stringify(tool.args, null, 2)}
            </pre>
            {tool.output && (
                <pre className="max-h-80 overflow-auto border-t pt-3 whitespace-pre-wrap">
                    {tool.output}
                </pre>
            )}
        </div>
    );
};
