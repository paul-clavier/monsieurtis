import { cn } from "@monsieurtis/ui/lib/utils";

/** Lines that start with "-" went, those with "+" came. */
export const DiffView = ({
    text,
    className,
}: {
    text: string;
    className?: string;
}) => (
    <pre
        className={cn(
            "selectable overflow-auto rounded-md border bg-card py-2 font-mono text-xs leading-5",
            className,
        )}
    >
        {text.split("\n").map((line, i) => (
            <div
                key={i}
                className={cn(
                    "px-3 break-all whitespace-pre-wrap",
                    line.startsWith("+") &&
                        "bg-green-500/15 text-green-900 dark:text-green-200",
                    line.startsWith("-") &&
                        "bg-red-500/15 text-red-900 dark:text-red-200",
                    line.startsWith("@@") && "text-muted-foreground",
                )}
            >
                {line === "@@" ? "⋯" : line || " "}
            </div>
        ))}
    </pre>
);
