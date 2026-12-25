import { dateTime } from "#/utils/format";
import { diffLines } from "#shared/diff";
import type { Version } from "#shared/types";
import { Button } from "@monsieurtis/ui/components/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@monsieurtis/ui/components/dialog";
import { cn } from "@monsieurtis/ui/lib/utils";
import { HistoryIcon } from "lucide-react";
import { useState } from "react";
import { DiffView } from "./diff-view";

/** What something was before its last changes, to go back to one of them. */
export const History = <T,>({
    versions,
    current,
    textOf,
    onRestore,
}: {
    versions: Version<T>[];
    /** As it is in the form. */
    current: T;
    textOf: (content: T) => string;
    /** Fills the form: the user saves it. */
    onRestore: (content: T) => void;
}) => {
    const [open, setOpen] = useState(false);
    const [picked, setPicked] = useState<string | null>(null);
    const version = versions.find((v) => v.id === picked) ?? versions[0];
    if (!version) return null;
    const diff = open
        ? diffLines(textOf(current), textOf(version.content)).join("\n")
        : "";
    return (
        <>
            <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setOpen(true)}
            >
                <HistoryIcon /> History
            </Button>
            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent className="flex max-h-[85vh] flex-col sm:max-w-4xl">
                    <DialogHeader>
                        <DialogTitle>History</DialogTitle>
                        <DialogDescription>
                            What going back to a version changes.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="flex min-h-64 flex-1 gap-4 overflow-hidden">
                        <ul className="w-44 shrink-0 overflow-y-auto">
                            {versions.map(({ id, createdAt }) => (
                                <li key={id}>
                                    <button
                                        type="button"
                                        aria-pressed={id === version.id}
                                        className={cn(
                                            "h-8 w-full truncate rounded-md px-2 text-left text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
                                            id === version.id && "bg-accent",
                                        )}
                                        onClick={() => setPicked(id)}
                                    >
                                        {dateTime(createdAt)}
                                    </button>
                                </li>
                            ))}
                        </ul>
                        {diff ? (
                            <DiffView text={diff} className="min-w-0 flex-1" />
                        ) : (
                            <p className="text-sm text-muted-foreground">
                                The same as now
                            </p>
                        )}
                    </div>
                    <DialogFooter>
                        <Button
                            type="button"
                            disabled={!diff}
                            onClick={() => {
                                onRestore(version.content);
                                setOpen(false);
                            }}
                        >
                            Restore
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
};
