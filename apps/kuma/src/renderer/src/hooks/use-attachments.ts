import { act } from "#/api";
import { MAX_FILE, MAX_FILES, MAX_FILES_SIZE } from "#shared/attachments";
import type { Attachment } from "#shared/types";
import type { ClipboardEvent, DragEvent } from "react";
import { useState } from "react";
import { toast } from "sonner";

/** Those not sent yet, for when the user comes back to the message. */
const kept = new Map<string, Attachment[]>();

const sizeOf = (files: Attachment[]) =>
    files.reduce((sum, file) => sum + file.data.length * 0.75, 0);

const read = (file: File) =>
    new Promise<Attachment>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () =>
            resolve({
                name: file.name || "file",
                data: (reader.result as string).replace(/^[^,]*,/, ""),
            });
        reader.onerror = () => reject(new Error(`Can't read ${file.name}`));
        reader.readAsDataURL(file);
    });

/** The files that go with a message: picked, pasted or dropped. */
export const useAttachments = (key: string) => {
    const [files, setFiles] = useState<Attachment[]>(() => kept.get(key) ?? []);
    const set = (next: Attachment[]) => {
        kept.set(key, next);
        setFiles(next);
    };
    const add = (more: Attachment[]) => {
        const next = [...(kept.get(key) ?? []), ...more];
        if (next.length > MAX_FILES)
            return void toast.error(`Add ${MAX_FILES} files at most`);
        if (sizeOf(next) > MAX_FILES_SIZE)
            return void toast.error("20 MB of files at most in a message");
        set(next);
    };
    const addFiles = async (list: File[]) => {
        const large = list.find((file) => file.size > MAX_FILE);
        if (large)
            return void toast.error(`${large.name} is larger than 10 MB`);
        try {
            add(await Promise.all(list.map(read)));
        } catch (error) {
            toast.error((error as Error).message);
        }
    };
    return {
        files,
        set,
        remove: (index: number) => set(files.filter((_, i) => i !== index)),
        /** Returns the paths of those too large to be sent. */
        pick: async (): Promise<string[]> => {
            const picked = await act("pickFiles");
            if (!picked.ok) return [];
            if (picked.value.files.length > 0) add(picked.value.files);
            return picked.value.large;
        },
        /** For the box that the message is written in. */
        handlers: {
            onPaste: (event: ClipboardEvent) => {
                const { clipboardData } = event;
                // A copied table is a picture too: its text is better.
                if (
                    clipboardData.files.length === 0 ||
                    clipboardData.getData("text/plain")
                )
                    return;
                event.preventDefault();
                void addFiles([...clipboardData.files]);
            },
            onDragOver: (event: DragEvent) => {
                if (event.dataTransfer.types.includes("Files"))
                    event.preventDefault();
            },
            onDrop: (event: DragEvent) => {
                if (event.dataTransfer.files.length === 0) return;
                event.preventDefault();
                void addFiles([...event.dataTransfer.files]);
            },
        },
    };
};
