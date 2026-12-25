import { pictureType } from "#shared/artefact-kinds";
import type { Attachment } from "#shared/types";
import { FileIcon, XIcon } from "lucide-react";
import { memo } from "react";

/** Under a message that isn't sent yet. */
export const Attachments = memo(
    ({
        files,
        onRemove,
    }: {
        files: Attachment[];
        onRemove: (index: number) => void;
    }) => (
        <ul
            aria-label="Files"
            className="flex w-full flex-wrap gap-2 px-4 pt-3.5"
        >
            {files.map((file, i) => {
                const type = pictureType(file.name);
                return (
                    <li
                        key={i}
                        className="flex h-10 max-w-56 items-center gap-2 rounded-lg border pr-1 pl-2 text-xs"
                    >
                        {type ? (
                            <img
                                alt=""
                                src={`data:${type};base64,${file.data}`}
                                className="-ml-1 size-8 rounded-md object-cover"
                            />
                        ) : (
                            <FileIcon className="size-4 shrink-0 text-muted-foreground" />
                        )}
                        <span className="truncate">{file.name}</span>
                        <button
                            type="button"
                            aria-label={`Remove ${file.name}`}
                            className="rounded-sm p-1 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                            onClick={() => onRemove(i)}
                        >
                            <XIcon className="size-3.5" />
                        </button>
                    </li>
                );
            })}
        </ul>
    ),
    (before, now) => before.files === now.files,
);
