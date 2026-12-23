import { useApi } from "#/api";
import type { ToolBlock } from "#shared/conversation";
import { Button } from "@monsieurtis/ui/components/button";
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from "@monsieurtis/ui/components/collapsible";
import { Spinner } from "@monsieurtis/ui/components/spinner";
import { CheckIcon, FileCode2Icon, XIcon } from "lucide-react";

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
    create_tool: "Suggest a tool",
    tool_search: "Search tools",
};

/** What a call is about, in a few words. */
const summaryOf = ({ args }: ToolBlock): string => {
    const value =
        args.command ??
        args.path ??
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

const savedArtefact = (
    tool: ToolBlock,
): { id: string; title: string } | null => {
    if (tool.name !== "artefact_save" || tool.status !== "done") return null;
    try {
        return JSON.parse(tool.output) as { id: string; title: string };
    } catch {
        return null;
    }
};

export const ToolCall = ({
    tool,
    onOpenArtefact,
}: {
    tool: ToolBlock;
    onOpenArtefact: (id: string) => void;
}) => {
    const { data: artefacts = [] } = useApi("listArtefacts");
    const saved = savedArtefact(tool);
    const artefact = saved && artefacts.find((a) => a.id === saved.id);
    return (
        <div className="flex flex-col gap-2">
            <Collapsible>
                <CollapsibleTrigger className="flex w-full items-center gap-2 rounded-md px-2 py-1 text-left text-sm text-muted-foreground hover:bg-accent/50">
                    {tool.status === "done" ? (
                        <CheckIcon aria-label="Done" className="size-3.5" />
                    ) : tool.status === "error" ? (
                        <XIcon
                            aria-label="Failed"
                            className="size-3.5 text-destructive"
                        />
                    ) : (
                        <Spinner className="size-3.5" />
                    )}
                    <span className="shrink-0 font-medium">
                        {LABELS[tool.name] ??
                            tool.name
                                .replace(/^mcp__/, "")
                                .replace("__", ": ")
                                .replaceAll("_", " ")}
                    </span>
                    <span className="truncate font-mono text-xs">
                        {summaryOf(tool)}
                    </span>
                </CollapsibleTrigger>
                <CollapsibleContent>
                    <div className="selectable mt-1 flex flex-col gap-2 rounded-md bg-muted p-3 font-mono text-xs">
                        <pre className="max-h-60 overflow-auto whitespace-pre-wrap">
                            {typeof tool.args.command === "string"
                                ? tool.args.command
                                : JSON.stringify(tool.args, null, 2)}
                        </pre>
                        {tool.output && (
                            <pre className="max-h-80 overflow-auto border-t pt-2 whitespace-pre-wrap">
                                {tool.output}
                            </pre>
                        )}
                    </div>
                </CollapsibleContent>
            </Collapsible>
            {artefact && (
                <Button
                    variant="outline"
                    className="h-auto justify-start self-start py-2.5"
                    onClick={() => onOpenArtefact(artefact.id)}
                >
                    <FileCode2Icon /> {artefact.title}
                </Button>
            )}
        </div>
    );
};
