import { act, invoke } from "#/api";
import { useConversation } from "#/hooks/use-conversation";
import { Button } from "@monsieurtis/ui/components/button";
import {
    InputGroup,
    InputGroupAddon,
    InputGroupTextarea,
} from "@monsieurtis/ui/components/input-group";
import { cn } from "@monsieurtis/ui/lib/utils";
import { ArrowUpIcon, SquareIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ConversationView } from "./conversation-view";
import { MESSAGE_BOX, MESSAGE_TEXT } from "./message-box";
import { PanelHeader } from "./panel";

/** Questions on the side: it knows the conversation, and adds nothing to it. */
export const SideChatPanel = ({
    sessionId,
    onClose,
}: {
    sessionId: string;
    onClose: () => void;
}) => {
    const [id, setId] = useState<string | null>(null);
    useEffect(() => {
        let open = true;
        const find = async () => {
            const found = await act("openSideChat", sessionId);
            if (open && found.ok) setId(found.value);
        };
        void find();
        return () => {
            open = false;
        };
    }, [sessionId]);

    const clear = async () => {
        const next = await act("clearSideChat", sessionId);
        if (next.ok) setId(next.value);
    };
    return (
        <section
            aria-label="Side chat"
            className="flex h-full min-h-0 flex-col bg-background"
        >
            <PanelHeader label="side chat" onClose={onClose}>
                <span className="px-1 text-sm font-medium">Side chat</span>
                <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 text-muted-foreground"
                    disabled={!id}
                    onClick={() => void clear()}
                >
                    Clear
                </Button>
            </PanelHeader>
            {id && <Chat key={id} id={id} />}
        </section>
    );
};

const Chat = ({ id }: { id: string }) => {
    const conversation = useConversation(id);
    const [text, setText] = useState("");
    const busy =
        conversation?.status === "running" ||
        conversation?.status === "waiting";

    const send = async () => {
        const message = text.trim();
        if (!message) return;
        setText("");
        try {
            await invoke("sendMessage", id, message);
        } catch (error) {
            toast.error((error as Error).message);
            setText((typed) => typed || message);
        }
    };
    const stop = async () => {
        const stopped = await act("stopSession", id);
        if (stopped.ok && stopped.value.length > 0)
            setText((typed) =>
                [...stopped.value, typed].filter(Boolean).join("\n"),
            );
    };
    return (
        <>
            <ConversationView
                conversation={conversation}
                running={conversation?.status === "running"}
                className="px-4 pt-4 pb-6"
                empty="Ask something about this session. The answer stays here, and nothing is changed."
            />
            <div className="px-3 pb-3">
                <InputGroup className={MESSAGE_BOX}>
                    <InputGroupTextarea
                        autoFocus
                        aria-label="Side question"
                        placeholder="Ask on the side"
                        className={cn(MESSAGE_TEXT, "max-h-40 min-h-10")}
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.nativeEvent.isComposing) return;
                            if (e.key === "Enter" && !e.shiftKey) {
                                e.preventDefault();
                                void send();
                            }
                            if (e.key === "Escape" && busy) void stop();
                        }}
                    />
                    <InputGroupAddon align="block-end" className="px-2 pb-2">
                        {busy && (
                            <Button
                                size="icon-sm"
                                variant="outline"
                                className="ml-auto"
                                aria-label="Stop"
                                onClick={() => void stop()}
                            >
                                <SquareIcon className="size-3 fill-current" />
                            </Button>
                        )}
                        <Button
                            size="icon-sm"
                            className={cn(!busy && "ml-auto")}
                            aria-label="Send"
                            disabled={!text.trim()}
                            onClick={() => void send()}
                        >
                            <ArrowUpIcon />
                        </Button>
                    </InputGroupAddon>
                </InputGroup>
            </div>
        </>
    );
};
