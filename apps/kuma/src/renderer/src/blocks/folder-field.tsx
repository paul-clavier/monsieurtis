import { act, useApi } from "#/api";
import { shortPath } from "#/utils/format";
import { Button } from "@monsieurtis/ui/components/button";
import { cn } from "@monsieurtis/ui/lib/utils";
import { FolderIcon, XIcon } from "lucide-react";

/** The folder a session works in. Empty by default. */
export const FolderField = ({
    folder,
    onChange,
    quiet = false,
}: {
    /** Without a box, for the bar under a message. */
    quiet?: boolean;
    folder: string | null;
    onChange: (folder: string | null) => void;
}) => {
    const { data: state } = useApi("getState");
    const pick = async () => {
        const picked = await act("pickFolder");
        if (picked.ok && picked.value) onChange(picked.value);
    };
    return (
        <div className="flex min-w-0 items-center">
            <Button
                type="button"
                variant={quiet ? "ghost" : "outline"}
                size="sm"
                className={cn(
                    "max-w-52 min-w-0 shrink",
                    quiet && "px-2 font-normal text-muted-foreground",
                )}
                onClick={() => void pick()}
            >
                <FolderIcon />
                <span className="truncate">
                    {folder
                        ? shortPath(folder, state?.home ?? "")
                        : "Empty folder"}
                </span>
            </Button>
            {folder && (
                <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Use an empty folder"
                    onClick={() => onChange(null)}
                >
                    <XIcon />
                </Button>
            )}
        </div>
    );
};
