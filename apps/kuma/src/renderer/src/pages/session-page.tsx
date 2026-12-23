import { act, useApi } from "#/api";
import { ApprovalCard } from "#/blocks/approval-card";
import { ArtefactFrame } from "#/blocks/artefact-frame";
import { Composer } from "#/blocks/composer";
import { Markdown } from "#/blocks/markdown";
import { ToolCall } from "#/blocks/tool-call";
import { useConversation } from "#/hooks/use-conversation";
import { PageHeader } from "#/layouts/page";
import { shortPath } from "#/utils/format";
import type { Block, Item } from "#shared/conversation";
import { Alert, AlertDescription } from "@monsieurtis/ui/components/alert";
import { Button } from "@monsieurtis/ui/components/button";
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from "@monsieurtis/ui/components/collapsible";
import { Spinner } from "@monsieurtis/ui/components/spinner";
import { cn } from "@monsieurtis/ui/lib/utils";
import { StarIcon, XIcon } from "lucide-react";
import { memo, useEffect, useRef, useState } from "react";

export const SessionPage = ({ id }: { id: string }) => {
    const { data: sessions } = useApi("listSessions");
    const { data: artefacts = [] } = useApi("listArtefacts");
    const { data: state } = useApi("getState");
    const session = sessions?.find((s) => s.id === id);
    const conversation = useConversation(id);
    const [artefactId, setArtefactId] = useState<string | null>(null);
    const artefact = artefacts.find((a) => a.id === artefactId);
    const scroller = useRef<HTMLDivElement>(null);
    const atEnd = useRef(true);

    // Reading it is what marks it as read.
    const unread = session?.unread;
    useEffect(() => {
        const markRead = () => {
            if (unread && document.hasFocus())
                void act("updateSession", id, { unread: false });
        };
        markRead();
        window.addEventListener("focus", markRead);
        return () => window.removeEventListener("focus", markRead);
    }, [id, unread]);

    // Follows the end, unless the user scrolled up to read.
    useEffect(() => {
        const element = scroller.current;
        if (element && atEnd.current) element.scrollTop = element.scrollHeight;
    }, [conversation]);

    if (!sessions) return null;
    if (!session) return <PageHeader title="Deleted session" />;
    const busy = session.status === "running" && !conversation?.streaming;

    return (
        <div className="flex h-full min-h-0">
            <div className="flex min-w-0 flex-1 flex-col">
                <PageHeader title={session.title}>
                    {session.folder && (
                        <span className="max-w-64 truncate text-xs text-muted-foreground">
                            {shortPath(session.folder, state?.home ?? "")}
                        </span>
                    )}
                    <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-pressed={session.favorite}
                        aria-label="Favorite"
                        onClick={() =>
                            void act("updateSession", id, {
                                favorite: !session.favorite,
                            })
                        }
                    >
                        <StarIcon
                            className={cn(session.favorite && "fill-current")}
                        />
                    </Button>
                </PageHeader>
                <div
                    ref={scroller}
                    className="min-h-0 flex-1 overflow-y-auto"
                    onScroll={(e) => {
                        const el = e.currentTarget;
                        atEnd.current =
                            el.scrollHeight - el.scrollTop - el.clientHeight <
                            60;
                    }}
                >
                    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-6 py-6">
                        {conversation?.items.map((item) => (
                            <ConversationItem
                                key={item.id}
                                item={item}
                                onOpenArtefact={setArtefactId}
                            />
                        ))}
                        {conversation?.approvals.map((approval) => (
                            <ApprovalCard
                                key={approval.id}
                                approval={approval}
                            />
                        ))}
                        {busy && <Spinner aria-label="Working" />}
                        {conversation?.queued.map((text, i) => (
                            <UserMessage key={i} text={text} queued />
                        ))}
                        {conversation?.error && (
                            <Failure message={conversation.error} />
                        )}
                    </div>
                </div>
                <div className="mx-auto w-full max-w-3xl px-6 pb-5">
                    <Composer session={session} />
                </div>
            </div>
            {artefact && (
                <aside className="flex w-1/2 min-w-80 flex-col border-l">
                    <header className="drag flex h-12 shrink-0 items-center gap-2 border-b px-3">
                        <span className="min-w-0 flex-1 truncate font-medium">
                            {artefact.title}
                        </span>
                        <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label="Close"
                            onClick={() => setArtefactId(null)}
                        >
                            <XIcon />
                        </Button>
                    </header>
                    <ArtefactFrame
                        key={`${artefact.id}-${artefact.updatedAt}`}
                        id={artefact.id}
                        title={artefact.title}
                    />
                </aside>
            )}
        </div>
    );
};

const Failure = ({ message }: { message: string }) => (
    <Alert variant="destructive">
        <AlertDescription className="selectable break-words whitespace-pre-wrap">
            {message}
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
            "selectable max-w-[85%] self-end rounded-xl bg-muted px-4 py-2.5 break-words whitespace-pre-wrap",
            queued && "opacity-50",
        )}
    >
        {text}
    </div>
);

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
                {item.error === "Stopped" ? (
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
            <CollapsibleTrigger className="text-xs text-muted-foreground hover:underline">
                Thinking
            </CollapsibleTrigger>
            <CollapsibleContent className="selectable mt-1 border-l-2 pl-3 text-sm whitespace-pre-wrap text-muted-foreground">
                {block.text}
            </CollapsibleContent>
        </Collapsible>
    );
};
