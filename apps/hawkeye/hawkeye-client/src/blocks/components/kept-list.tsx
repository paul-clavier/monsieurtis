import { Button } from "@monsieurtis/ui/components/button";
import { XIcon } from "lucide-react";

interface KeptListProps {
    title: string;
    items: { id: string; text: string }[];
    /** For what is code. */
    isCode?: boolean;
    onPick: (id: string) => void;
    onForget: (ids: string[]) => void;
}

/** What this browser keeps: to open again, or to delete. */
export const KeptList = ({
    title,
    items,
    isCode = false,
    onPick,
    onForget,
}: KeptListProps) => (
    <section aria-label={title} className="flex min-h-0 flex-col gap-1 text-sm">
        <div className="flex items-center justify-between text-muted-foreground">
            <h2>{title}</h2>
            <Button
                size="xs"
                variant="ghost"
                onClick={() => onForget(items.map(({ id }) => id))}
            >
                Delete all
            </Button>
        </div>
        <ul className="-mx-2 min-h-0 overflow-y-auto">
            {items.map(({ id, text }) => (
                <li
                    key={id}
                    className="flex items-center rounded-md pr-1 hover:bg-muted"
                >
                    <button
                        type="button"
                        title={text}
                        className={`min-w-0 flex-1 cursor-pointer truncate px-2 py-1.5 text-left ${isCode ? "font-mono text-xs" : ""}`}
                        onClick={() => onPick(id)}
                    >
                        {text}
                    </button>
                    <Button
                        size="icon-xs"
                        variant="ghost"
                        className="text-muted-foreground"
                        aria-label={`Delete: ${text}`}
                        onClick={() => onForget([id])}
                    >
                        <XIcon />
                    </Button>
                </li>
            ))}
        </ul>
    </section>
);
