import { SqlTable } from "@/blocks/sql-table";
import type { Query, Turn } from "@/utils/conversation";
import { ChevronRightIcon } from "lucide-react";
import { memo } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

/** A question, what was queried for it, and the answer. */
export const AgentTurn = memo(({ turn }: { turn: Turn }) => {
    const { question, queries, text, error, isDone } = turn;
    return (
        <article className="flex flex-col gap-3">
            <p className="max-w-[85%] self-end rounded-2xl rounded-br-md bg-secondary px-3.5 py-2 whitespace-pre-wrap">
                {question}
            </p>
            {queries.length > 0 && (
                <div className="flex flex-col gap-1">
                    {queries.map((query) => (
                        <QueryDetail key={query.id} query={query} />
                    ))}
                </div>
            )}
            {text && <Answer text={text} />}
            {error && <p className="text-sm text-muted-foreground">{error}</p>}
            {!isDone && !text && (
                <p className="animate-pulse text-sm text-muted-foreground">
                    {queries.length > 0
                        ? "Reading the rows…"
                        : "Looking for it…"}
                </p>
            )}
        </article>
    );
});
AgentTurn.displayName = "AgentTurn";

/**
 * A model wrote it, after it read what strangers wrote: text and tables only. A
 * link could lead anywhere, and an image tell its server what was asked.
 */
const Answer = ({ text }: { text: string }) => (
    <div className="answer">
        <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            skipHtml
            disallowedElements={["a", "img"]}
            unwrapDisallowed
        >
            {text}
        </ReactMarkdown>
    </div>
);

const QueryDetail = ({ query }: { query: Query }) => {
    const { sql, rows, reason } = query;
    const count = rows && `${rows.rows.length}${rows.hasMore ? "+" : ""}`;
    return (
        <details className="group rounded-md border text-sm">
            <summary className="flex cursor-pointer list-none items-center gap-1.5 px-2.5 py-1.5 text-muted-foreground hover:text-foreground">
                <ChevronRightIcon className="size-3.5 shrink-0 transition-transform group-open:rotate-90" />
                <span className="truncate">
                    {reason
                        ? "A query that didn't work"
                        : rows
                          ? `Query: ${count} ${count === "1" ? "row" : "rows"}`
                          : "Query…"}
                </span>
            </summary>
            <pre className="overflow-x-auto border-t bg-muted/50 px-3 py-2 text-xs whitespace-pre-wrap">
                {sql}
            </pre>
            {reason && (
                <p className="border-t px-3 py-2 text-xs text-muted-foreground">
                    {reason}
                </p>
            )}
            {rows && rows.rows.length > 0 && <SqlTable rows={rows} />}
        </details>
    );
};
