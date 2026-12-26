import { ApprovalCard, QuestionCard } from "#/blocks/approval-card";
import { ManageUsage } from "#/blocks/chatgpt";
import { Markdown } from "#/blocks/markdown";
import { ThinkingPaws } from "#/blocks/paws";
import {
    labelOf,
    LINE,
    LineChevron,
    SavedArtefacts,
    summaryOf,
    ToolCall,
} from "#/blocks/tool-call";
import { PLAN_LIMIT, readableError } from "#/utils/format";
import { pictureType } from "#shared/artefact-kinds";
import { splitFiles } from "#shared/attachments";
import type { Conversation, ToolBlock } from "#shared/conversation";
import { STOPPED } from "#shared/conversation";
import type { Entry, Step } from "#shared/steps";
import { entriesOf } from "#shared/steps";
import { Alert, AlertDescription } from "@monsieurtis/ui/components/alert";
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from "@monsieurtis/ui/components/collapsible";
import { Spinner } from "@monsieurtis/ui/components/spinner";
import { cn } from "@monsieurtis/ui/lib/utils";
import { FileIcon, ListChecksIcon } from "lucide-react";
import { memo, useEffect, useRef } from "react";

const nothing = () => undefined;

/** What was said, what waits for an answer, and what is going on. */
export const ConversationView = ({
    conversation,
    running,
    className,
    empty,
    onOpenArtefact = nothing,
}: {
    conversation: Conversation | null;
    running: boolean;
    className?: string;
    /** Shown before the first message. */
    empty?: string;
    onOpenArtefact?: (id: string) => void;
}) => {
    const scroller = useRef<HTMLDivElement>(null);
    const atEnd = useRef(true);
    const busy = running && !conversation?.streaming;

    // Follows the end, unless the user scrolled up to read.
    useEffect(() => {
        const element = scroller.current;
        if (element && atEnd.current) element.scrollTop = element.scrollHeight;
    }, [conversation]);

    return (
        <div
            ref={scroller}
            className="min-h-0 flex-1 overflow-y-auto"
            onScroll={(e) => {
                const el = e.currentTarget;
                atEnd.current =
                    el.scrollHeight - el.scrollTop - el.clientHeight < 60;
            }}
        >
            <div className={cn("flex w-full flex-col gap-5", className)}>
                {empty &&
                    conversation?.items.length === 0 &&
                    conversation.status === "idle" && (
                        <p className="text-sm text-muted-foreground">{empty}</p>
                    )}
                {entriesOf(shownItems(conversation, busy)).map((entry) => (
                    <EntryView
                        key={entry.id}
                        entry={entry}
                        onOpenArtefact={onOpenArtefact}
                    />
                ))}
                {conversation?.approvals.map((approval) =>
                    approval.question ? (
                        <QuestionCard key={approval.id} approval={approval} />
                    ) : (
                        <ApprovalCard key={approval.id} approval={approval} />
                    ),
                )}
                {busy && <ThinkingPaws className="self-start text-paw" />}
                {conversation?.queued.map((text, i) => (
                    <UserMessage key={i} {...splitFiles(text)} queued />
                ))}
                {conversation?.error && (
                    <Failure message={conversation.error} />
                )}
            </div>
        </div>
    );
};

const Failure = ({ message }: { message: string }) => (
    <Alert variant="destructive">
        <AlertDescription className="selectable break-words whitespace-pre-wrap">
            {readableError(message)}
            {readableError(message) === PLAN_LIMIT && <ManageUsage />}
        </AlertDescription>
    </Alert>
);

const UserMessage = ({
    text,
    files = [],
    images = [],
    queued = false,
}: {
    text: string;
    files?: string[];
    images?: string[];
    queued?: boolean;
}) => {
    // Those shown as they are need no name.
    const named = files.filter(
        (path) => images.length === 0 || !pictureType(path),
    );
    return (
        <div className="flex max-w-[80%] flex-col items-end gap-2 self-end">
            {images.map((src, i) => (
                <img
                    key={i}
                    alt="Given with the message"
                    src={src}
                    className="max-h-64 max-w-full rounded-xl border"
                />
            ))}
            {named.map((path) => (
                <span
                    key={path}
                    title={path}
                    className="flex max-w-full items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs"
                >
                    <FileIcon className="size-4 shrink-0 text-muted-foreground" />
                    <span className="truncate">{path.split("/").at(-1)}</span>
                </span>
            ))}
            {text && (
                <div
                    className={cn(
                        "selectable max-w-full rounded-2xl rounded-br-sm px-4 py-2.5 text-[0.9375rem]/relaxed break-words whitespace-pre-wrap",
                        queued
                            ? "border border-dashed border-input text-muted-foreground"
                            : "bg-bubble",
                    )}
                >
                    {text}
                </div>
            )}
        </div>
    );
};

/** While Kuma tries again, a try that failed isn't an answer yet. */
const shownItems = (conversation: Conversation | null, busy: boolean) => {
    const items = conversation?.items ?? [];
    const last = items.at(-1);
    return busy &&
        last?.type === "assistant" &&
        last.error &&
        last.blocks.length === 0
        ? items.slice(0, -1)
        : items;
};

const EntryView = ({
    entry,
    onOpenArtefact,
}: {
    entry: Entry;
    onOpenArtefact: (id: string) => void;
}) => {
    switch (entry.type) {
        case "item":
            return entry.item.type === "user" ? (
                <UserMessage {...entry.item} />
            ) : (
                <div className="text-center text-xs text-muted-foreground">
                    {entry.item.text}
                </div>
            );
        case "text":
            return <Markdown text={entry.text} />;
        case "model":
            return (
                <div className="-mt-1 text-xs text-muted-foreground">
                    {entry.model}
                </div>
            );
        case "steps":
            return (
                <Steps steps={entry.steps} onOpenArtefact={onOpenArtefact} />
            );
        case "error":
            return entry.error === STOPPED ? (
                <div className="text-xs text-muted-foreground">Stopped</div>
            ) : (
                <Failure message={entry.error} />
            );
    }
};

const isTool = (step: Step): step is ToolBlock => step.type === "tool";

/** What was done between two texts: one line, whatever it took. */
const Steps = memo(
    ({
        steps,
        onOpenArtefact,
    }: {
        steps: Step[];
        onOpenArtefact: (id: string) => void;
    }) => {
        const tools = steps.filter(isTool);
        return (
            <div className="flex min-w-0 flex-col gap-2">
                {steps.length === 1 ? (
                    <StepView step={steps[0]!} />
                ) : (
                    <Collapsible>
                        <CollapsibleTrigger className={LINE}>
                            <StepsSummary steps={steps} />
                            <LineChevron />
                        </CollapsibleTrigger>
                        <CollapsibleContent className="mt-1 ml-2 flex flex-col gap-1 border-l pl-4">
                            {steps.map((step, i) => (
                                <StepView key={i} step={step} />
                            ))}
                        </CollapsibleContent>
                    </Collapsible>
                )}
                <SavedArtefacts tools={tools} onOpen={onOpenArtefact} />
            </div>
        );
    },
    (before, after) =>
        before.onOpenArtefact === after.onOpenArtefact &&
        before.steps.length === after.steps.length &&
        before.steps.every((step, i) => step === after.steps[i]),
);

const StepsSummary = ({ steps }: { steps: Step[] }) => {
    const tools = steps.filter(isTool);
    const current = tools.findLast(
        (t) => t.status !== "done" && t.status !== "error",
    );
    if (current)
        return (
            <>
                <Spinner className="size-4 shrink-0" />
                <span className="shrink-0 font-medium text-foreground">
                    {labelOf(current)}
                </span>
                <span className="truncate font-mono text-xs">
                    {summaryOf(current)}
                </span>
                <span className="shrink-0 text-xs">step {steps.length}</span>
            </>
        );
    const counts = new Map<string, number>();
    for (const tool of tools)
        counts.set(labelOf(tool), (counts.get(labelOf(tool)) ?? 0) + 1);
    return (
        <>
            <ListChecksIcon className="size-4 shrink-0" />
            <span className="shrink-0 font-medium text-foreground">
                {steps.length} steps
            </span>
            <span className="truncate text-xs">
                {[...counts]
                    .map(([label, n]) => (n > 1 ? `${label} ×${n}` : label))
                    .join(", ")}
            </span>
        </>
    );
};

const StepView = ({ step }: { step: Step }) =>
    isTool(step) ? (
        <ToolCall tool={step} />
    ) : (
        <Collapsible>
            <CollapsibleTrigger className={LINE}>
                Thinking
                <LineChevron />
            </CollapsibleTrigger>
            <CollapsibleContent className="selectable mt-1 border-l-2 pl-4 text-sm/relaxed whitespace-pre-wrap text-muted-foreground">
                {step.text}
            </CollapsibleContent>
        </Collapsible>
    );
