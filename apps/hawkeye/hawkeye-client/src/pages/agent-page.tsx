import { agentQuery } from "@/api/agent";
import { AgentTurn } from "@/blocks/agent-turn";
import { KeptList } from "@/blocks/components/kept-list";
import { Message } from "@/blocks/components/message";
import { useAgent } from "@/hooks/use-agent";
import { useConversations } from "@/hooks/use-history";
import { usePageMeta } from "@/hooks/use-page-meta";
import { AGENT_META } from "@monsieurtis/hawkeye-interfaces/domain/page-meta";
import { LONGEST_QUESTION } from "@monsieurtis/hawkeye-interfaces/dto/agent.dto";
import { useAuth } from "@monsieurtis/ory-react";
import { Button } from "@monsieurtis/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpIcon, SquareIcon } from "lucide-react";
import type { FormEvent, KeyboardEvent } from "react";
import { useEffect, useRef, useState } from "react";

const EXAMPLES = [
    "Who won the most matches on clay in one season?",
    "How often does Djokovic win after losing the first set?",
    "Which left-handers were in the top 10 in 2010?",
    "What is the longest Wimbledon final since 2000?",
];

export const AgentPage = () => {
    usePageMeta(AGENT_META);
    const { data, error, refetch } = useQuery(agentQuery);
    const { isAuthenticated, login } = useAuth();
    const { conversations, keep, forget } = useConversations();
    const { turns, isRunning, ask, stop, clear, open } = useAgent(keep);
    const [text, setText] = useState("");
    const end = useRef<HTMLDivElement>(null);
    const last = turns.at(-1);
    useEffect(() => {
        if (last) end.current?.scrollIntoView({ block: "end" });
    }, [last]);

    if (error) {
        return (
            <Message title="The agent didn't load" detail={error.message}>
                <Button onClick={() => void refetch()}>Try again</Button>
            </Message>
        );
    }
    if (!data) return <Message title="Loading…" />;
    if (!data.isAvailable) {
        return (
            <Message
                title="The agent isn't switched on yet"
                detail="It will answer questions about players, matches and records, from the same data as the other pages."
            />
        );
    }

    if (!isAuthenticated) {
        return (
            <Message
                title="Sign in to ask the agent"
                detail="It answers questions about players, matches and records. The other pages need no account."
            >
                <Button onClick={() => void login("/agent")}>Sign in</Button>
            </Message>
        );
    }

    const send = (question: string) => {
        if (!question.trim() || isRunning) return;
        setText("");
        void ask(question.trim());
    };
    const submit = (event: FormEvent) => {
        event.preventDefault();
        send(text);
    };
    const onKeyDown = (event: KeyboardEvent) => {
        // Not while a word is being composed, in Japanese for one.
        if (event.key !== "Enter" || event.shiftKey) return;
        if (event.nativeEvent.isComposing) return;
        event.preventDefault();
        send(text);
    };
    return (
        <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col pt-4">
            <div className="flex items-baseline justify-between">
                <h1 className="text-2xl font-semibold">Agent</h1>
                {turns.length > 0 && (
                    <Button size="sm" variant="ghost" onClick={clear}>
                        New conversation
                    </Button>
                )}
            </div>
            <p className="text-sm text-muted-foreground">
                Ask about players, matches or records. It queries the data of
                this site, and shows how.
            </p>
            <div className="flex flex-1 flex-col gap-8 py-6">
                {turns.length === 0 && (
                    <ul className="flex flex-col items-start gap-2">
                        {EXAMPLES.map((example) => (
                            <li key={example}>
                                <button
                                    type="button"
                                    className="cursor-pointer rounded-2xl border px-3.5 py-2 text-left text-sm hover:bg-muted"
                                    onClick={() => send(example)}
                                >
                                    {example}
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
                {turns.length === 0 && conversations.length > 0 && (
                    <KeptList
                        title="Earlier, kept in this browser"
                        items={conversations.map(({ id, title }) => ({
                            id,
                            text: title,
                        }))}
                        onPick={(id) => void open(id)}
                        onForget={(ids) => void forget(ids)}
                    />
                )}
                {turns.map((turn, i) => (
                    <AgentTurn key={i} turn={turn} />
                ))}
                {/* Under it is the field, that stays at the bottom. */}
                <div ref={end} className="scroll-mb-40" />
            </div>
            <form
                onSubmit={submit}
                className="sticky bottom-0 bg-background pb-3"
            >
                <div className="flex items-end gap-2 rounded-2xl border p-2 focus-within:ring-2 focus-within:ring-ring">
                    <textarea
                        aria-label="Your question"
                        placeholder="Ask a question"
                        rows={1}
                        maxLength={LONGEST_QUESTION}
                        value={text}
                        className="field-sizing-content max-h-40 min-h-8 flex-1 resize-none bg-transparent px-1.5 py-1 outline-none"
                        onChange={({ target }) => setText(target.value)}
                        onKeyDown={onKeyDown}
                    />
                    {isRunning ? (
                        <Button
                            type="button"
                            size="icon-sm"
                            aria-label="Stop"
                            onClick={stop}
                        >
                            <SquareIcon />
                        </Button>
                    ) : (
                        <Button
                            size="icon-sm"
                            aria-label="Send"
                            disabled={!text.trim()}
                        >
                            <ArrowUpIcon />
                        </Button>
                    )}
                </div>
                <p className="pt-2 text-xs text-muted-foreground">
                    It can be wrong: open its queries to check. Your questions
                    go to Google's Gemini, so write nothing private.
                </p>
            </form>
        </div>
    );
};
