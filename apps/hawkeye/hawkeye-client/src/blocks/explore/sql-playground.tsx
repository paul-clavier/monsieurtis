import { runSql } from "@/api/playground";
import { SqlTable } from "@/blocks/sql-table";
import { LONGEST_SQL } from "@monsieurtis/hawkeye-interfaces/dto/agent.dto";
import { Button } from "@monsieurtis/ui/components/button";
import { useMutation } from "@tanstack/react-query";
import { PlayIcon, XIcon } from "lucide-react";
import { lazy, Suspense, useState } from "react";

const SqlEditor = lazy(() =>
    import("./sql-editor").then((module) => ({ default: module.SqlEditor })),
);

/** One SELECT, over as many tables as it needs. */
export const SqlPlayground = () => {
    const [text, setText] = useState("");
    const { mutate, data, error, isPending, reset } = useMutation({
        mutationFn: runSql,
    });
    const isTooLong = text.length > LONGEST_SQL;
    const canRun = !!text.trim() && !isTooLong && !isPending;
    const run = () => canRun && mutate(text);
    return (
        <section
            aria-label="SQL playground"
            className="overflow-hidden rounded-md border focus-within:border-ring"
        >
            <div className="relative min-h-26">
                <Suspense>
                    <SqlEditor onChange={setText} onRun={run} />
                </Suspense>
                <Button
                    size="sm"
                    className="absolute right-2 bottom-2"
                    disabled={!canRun}
                    title="Ctrl or ⌘ + Enter"
                    onClick={run}
                >
                    <PlayIcon />
                    {isPending ? "Running…" : "Run"}
                </Button>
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

const Note = ({ children }: { children: string }) => (
    <p className="border-t px-3 py-2 text-xs text-muted-foreground">
        {children}
    </p>
);
