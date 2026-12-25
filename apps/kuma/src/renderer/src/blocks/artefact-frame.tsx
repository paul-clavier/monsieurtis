import { act, invoke } from "#/api";
import { fileOfArtefact, parseCsv } from "#shared/artefact-kinds";
import type { Artefact, ArtefactKind } from "#shared/types";
import { Button } from "@monsieurtis/ui/components/button";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@monsieurtis/ui/components/table";
import { useQuery } from "@tanstack/react-query";
import type { LucideIcon } from "lucide-react";
import {
    DownloadIcon,
    FileCode2Icon,
    FileIcon,
    FileTextIcon,
    ImageIcon,
    TableIcon,
} from "lucide-react";
import { useEffect, useMemo, useRef } from "react";
import { toast } from "sonner";
import { Markdown } from "./markdown";

const ICONS: Record<ArtefactKind, LucideIcon> = {
    html: FileCode2Icon,
    markdown: FileTextIcon,
    text: FileTextIcon,
    csv: TableIcon,
    image: ImageIcon,
    pdf: FileIcon,
};

export const iconOf = ({ kind = "html" }: Pick<Artefact, "kind">) =>
    ICONS[kind];

/** Of a long table, what a window can show. */
const MAX_ROWS = 1000;

export const ArtefactFrame = ({ artefact }: { artefact: Artefact }) => {
    const { id, title, kind = "html" } = artefact;
    if (kind === "html") return <PageFrame id={id} title={title} />;
    if (kind === "pdf")
        return (
            <iframe
                title={title}
                src={`kuma-artefact://${id}/`}
                className="size-full"
            />
        );
    return <Content artefact={artefact} />;
};

const Content = ({
    artefact: { id, title, updatedAt },
}: {
    artefact: Artefact;
}) => {
    const { data, error } = useQuery({
        queryKey: ["readArtefact", id, updatedAt],
        queryFn: () => invoke("readArtefact", id),
    });
    if (error)
        return (
            <p role="alert" className="p-6 text-sm text-destructive">
                {error.message}
            </p>
        );
    if (!data) return null;
    return (
        <div className="min-h-0 flex-1 overflow-auto">
            {data.kind === "markdown" ? (
                <div className="mx-auto max-w-3xl px-6 py-8">
                    <Markdown text={data.content} />
                </div>
            ) : data.kind === "csv" ? (
                <CsvTable text={data.content} />
            ) : data.kind === "image" ? (
                <img
                    alt={title}
                    src={data.content}
                    className="mx-auto max-w-full p-6"
                />
            ) : (
                <pre className="selectable p-6 font-mono text-xs/relaxed whitespace-pre-wrap">
                    {data.content}
                </pre>
            )}
        </div>
    );
};

const CsvTable = ({ text }: { text: string }) => {
    const [head = [], ...rows] = useMemo(() => parseCsv(text), [text]);
    return (
        <>
            <Table className="selectable">
                <TableHeader>
                    <TableRow>
                        {head.map((cell, i) => (
                            <TableHead key={i} className="px-4">
                                {cell}
                            </TableHead>
                        ))}
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {rows.slice(0, MAX_ROWS).map((row, i) => (
                        <TableRow key={i}>
                            {row.map((cell, j) => (
                                <TableCell key={j} className="px-4">
                                    {cell}
                                </TableCell>
                            ))}
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
            {rows.length > MAX_ROWS && (
                <p className="p-4 text-xs text-muted-foreground">
                    and {(rows.length - MAX_ROWS).toLocaleString()} more rows,
                    in the file
                </p>
            )}
        </>
    );
};

export const DownloadArtefact = ({ artefact }: { artefact: Artefact }) => {
    const download = async () => {
        const read = await act("readArtefact", artefact.id);
        if (!read.ok) return;
        if (!read.value) return void toast.error("This artefact is gone");
        const { name, data, encoding } = fileOfArtefact(
            artefact.title,
            read.value,
        );
        await act("saveFile", name, data, encoding);
    };
    return (
        <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Download"
            title="Download"
            onClick={() => void download()}
        >
            <DownloadIcon />
        </Button>
    );
};

/** A page, which it answers when it reads or saves its data. */
const PageFrame = ({ id, title }: { id: string; title: string }) => {
    const frame = useRef<HTMLIFrameElement>(null);

    useEffect(() => {
        const onMessage = async (event: MessageEvent) => {
            const source = frame.current?.contentWindow;
            if (!source || event.source !== source) return;
            const { kuma, method, value } = event.data as {
                kuma?: number;
                method?: string;
                value?: unknown;
            };
            if (typeof kuma !== "number") return;
            let answer: unknown = null;
            if (method === "getState") {
                const state = await invoke("getArtefactState", id);
                answer = state ? JSON.parse(state) : null;
            }
            if (method === "setState")
                await invoke("setArtefactState", id, JSON.stringify(value));
            source.postMessage({ kuma, value: answer }, "*");
        };
        const listener = (event: MessageEvent) => void onMessage(event);
        window.addEventListener("message", listener);
        return () => window.removeEventListener("message", listener);
    }, [id]);

    return (
        <iframe
            ref={frame}
            title={title}
            src={`kuma-artefact://${id}/`}
            sandbox="allow-scripts allow-forms allow-modals"
            className="size-full bg-white"
        />
    );
};
