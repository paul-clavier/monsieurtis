import { runSql } from "@/api/playground";
import { KeptList } from "@/blocks/components/kept-list";
import { SqlTable } from "@/blocks/sql-table";
import { useQueryHistory } from "@/hooks/use-history";
import { LONGEST_SQL } from "@monsieurtis/hawkeye-interfaces/dto/agent.dto";
import { useAuth } from "@monsieurtis/ory-react";
import { Button } from "@monsieurtis/ui/components/button";
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@monsieurtis/ui/components/popover";
import { useMutation } from "@tanstack/react-query";
import { HistoryIcon, PlayIcon, XIcon } from "lucide-react";
import { lazy, Suspense, useRef, useState } from "react";
import type { SqlEditorHandle } from "./sql-editor";

const SqlEditor = lazy(() =>
    import("./sql-editor").then((module) => ({ default: module.SqlEditor })),
);

export const SqlPlayground = () => {
    const { isAuthenticated, login } = useAuth();
    if (isAuthenticated) return <Playground />;
    return (
        <section
            aria-label="SQL playground"
            className="flex items-center justify-between gap-4 rounded-md border px-3 py-2 text-sm text-muted-foreground"
        >
            Query all the tables at once, with SQL.
            <Button size="sm" variant="outline" onClick={() => void login()}>
                Sign in
            </Button>
        </section>
    );
};

/** One SELECT, over as many tables as it needs. */
const Playground = () => {
    const [text, setText] = useState("");
    const editor = useRef<SqlEditorHandle>(null);
    const { queries, keep, forget } = useQueryHistory();
    const { mutate, data, error, isPending, reset } = useMutation({
        mutationFn: runSql,
    });
    const isTooLong = text.length > LONGEST_SQL;
    const canRun = !!text.trim() && !isTooLong && !isPending;
    const run = () => {
        if (!canRun) return;
        void keep(text);
        mutate(text);
    };
    return (
        <section
            aria-label="SQL playground"
            className="overflow-hidden rounded-md border focus-within:border-ring"
        >
            <div className="relative min-h-26">
                <Suspense>
                    <SqlEditor ref={editor} onChange={setText} onRun={run} />
                </Suspense>
                <div className="absolute right-2 bottom-2 flex gap-1">
                    {queries.length > 0 && (
                        <QueryHistory
                            queries={queries}
                            onPick={(sql) => editor.current?.setText(sql)}
                            onForget={(sqls) => void forget(sqls)}
                        />
                    )}
                    <Button
                        size="sm"
                        disabled={!canRun}
                        title="Ctrl or ⌘ + Enter"
                        onClick={run}
                    >
                        <PlayIcon />
                        {isPending ? "Running…" : "Run"}
                    </Button>
                </div>
            </div>
            <div aria-live="polite">
                {isTooLong && (
                    <Note>{`At most ${LONGEST_SQL.toLocaleString("en")} characters.`}</Note>
                )}
                {error && <Note>{error.message}</Note>}
                {data && (
                    <>
                        <div className="flex h-8 items-center justify-between border-t bg-muted/50 pr-1 pl-3 text-xs text-muted-foreground">
                            <span>
                                {data.hasMore
                                    ? `The first ${data.rows.length} rows`
                                    : data.rows.length === 1
                                      ? "1 row"
                                      : `${data.rows.length} rows`}
                            </span>
                            <Button
                                variant="ghost"
                                size="icon-xs"
                                aria-label="Close the results"
                                onClick={reset}
                            >
                                <XIcon />
                            </Button>
                        </div>
                        {data.rows.length > 0 && <SqlTable rows={data} />}
                    </>
                )}
            </div>
        </section>
    );
};

interface QueryHistoryProps {
    queries: string[];
    onPick: (sql: string) => void;
    onForget: (queries: string[]) => void;
}

const QueryHistory = ({ queries, onPick, onForget }: QueryHistoryProps) => {
    const [isOpen, setIsOpen] = useState(false);
    return (
        <Popover open={isOpen} onOpenChange={setIsOpen}>
            <PopoverTrigger asChild>
                <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label="Queries you ran"
                    title="Queries you ran"
                >
                    <HistoryIcon />
                </Button>
            </PopoverTrigger>
            <PopoverContent
                align="end"
                className="flex max-h-80 w-[min(32rem,calc(100vw-2rem))] flex-col p-3"
                // The editor takes the focus, when a query is put in it.
                onCloseAutoFocus={(event) => event.preventDefault()}
            >
                <KeptList
                    title="Earlier, kept in this browser"
                    isCode
                    items={queries.map((sql) => ({ id: sql, text: sql }))}
                    onPick={(sql) => {
                        setIsOpen(false);
                        onPick(sql);
                    }}
                    onForget={onForget}
                />
            </PopoverContent>
        </Popover>
    );
};

const Note = ({ children }: { children: string }) => (
    <p className="border-t px-3 py-2 text-xs text-muted-foreground">
        {children}
    </p>
);
