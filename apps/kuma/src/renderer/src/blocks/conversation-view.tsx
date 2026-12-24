import { ApprovalCard } from "#/blocks/approval-card";
import { ManageUsage } from "#/blocks/chatgpt";
import { Markdown } from "#/blocks/markdown";
import { ThinkingPaws } from "#/blocks/paws";
import { ToolCall } from "#/blocks/tool-call";
import { PLAN_LIMIT, readableError } from "#/utils/format";
import type { Block, Conversation, Item } from "#shared/conversation";
import { STOPPED } from "#shared/conversation";
import { Alert, AlertDescription } from "@monsieurtis/ui/components/alert";
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from "@monsieurtis/ui/components/collapsible";
import { cn } from "@monsieurtis/ui/lib/utils";
import { ChevronRightIcon } from "lucide-react";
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
            <div className={cn("flex w-full flex-col gap-6", className)}>
                {empty &&
                    conversation?.items.length === 0 &&
                    conversation.status === "idle" && (
                        <p className="text-sm text-muted-foreground">{empty}</p>
                    )}
                {shownItems(conversation, busy).map((item) => (
                    <ConversationItem
                        key={item.id}
                        item={item}
                        onOpenArtefact={onOpenArtefact}
                    />
                ))}
                {conversation?.approvals.map((approval) => (
                    <ApprovalCard key={approval.id} approval={approval} />
                ))}
                {busy && <ThinkingPaws className="self-start text-paw" />}
                {conversation?.queued.map((text, i) => (
                    <UserMessage key={i} text={text} queued />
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
    queued = false,
}: {
    text: string;
    queued?: boolean;
}) => (
    <div
        className={cn(
            "selectable max-w-[80%] self-end rounded-2xl rounded-br-sm px-4 py-2.5 text-[0.9375rem]/relaxed break-words whitespace-pre-wrap",
            queued
                ? "border border-dashed border-input text-muted-foreground"
                : "bg-bubble",
        )}
    >
        {text}
    </div>
);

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

const ConversationItem = memo(
    ({
        item,
        onOpenArtefact,
    }: {
        item: Item;
        onOpenArtefact: (id: string) => void;
    }) => {
        if (item.type === "user") return <UserMessage text={item.text} />;
        if (item.type === "notice")
            return (
                <div className="text-center text-xs text-muted-foreground">
                    {item.text}
                </div>
            );
        return (
            <div className="flex min-w-0 flex-col gap-3">
                {item.blocks.map((block, i) => (
                    <BlockView
                        key={i}
                        block={block}
                        onOpenArtefact={onOpenArtefact}
                    />
                ))}
                {item.model && item.blocks.some((b) => b.type === "text") && (
                    <div className="text-xs text-muted-foreground">
                        {item.model}
                    </div>
                )}
                {item.error === STOPPED ? (
                    <div className="text-xs text-muted-foreground">Stopped</div>
                ) : (
                    item.error && <Failure message={item.error} />
                )}
            </div>
        );
    },
);

const BlockView = ({
    block,
    onOpenArtefact,
}: {
    block: Block;
    onOpenArtefact: (id: string) => void;
}) => {
    if (block.type === "tool")
        return <ToolCall tool={block} onOpenArtefact={onOpenArtefact} />;
    if (!block.text.trim()) return null;
    if (block.type === "text") return <Markdown text={block.text} />;
    return (
        <Collapsible>
            <CollapsibleTrigger className="group -ml-1 flex items-center gap-1 rounded-sm px-1 text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
                Thinking
                <ChevronRightIcon className="size-3.5 transition-transform group-data-[state=open]:rotate-90" />
            </CollapsibleTrigger>
            <CollapsibleContent className="selectable mt-2 border-l-2 pl-4 text-sm/relaxed whitespace-pre-wrap text-muted-foreground">
                {block.text}
            </CollapsibleContent>
        </Collapsible>
    );
};
