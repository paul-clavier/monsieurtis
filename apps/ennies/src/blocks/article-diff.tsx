import { Avatar } from "@monsieurtis/ui/components/avatar";
import {
    ChevronDownIcon,
    ExternalLinkIcon,
    FileDiffIcon,
    FileMinusIcon,
    FilePlusIcon,
    FileTextIcon,
    TriangleAlertIcon,
    UnfoldVerticalIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { useMemo, useState } from "react";
import type { ComparedText } from "../domain/comparison.ts";
import type { DiffLine } from "../domain/diff.ts";
import { foldLines, isChanged, toLines } from "../domain/diff.ts";
import type { Person } from "../domain/dossier.entity.ts";
import { typeset } from "../domain/text.ts";
import { PersonAvatar } from "./components/person.tsx";

export type View = "unifie" | "cote" | "texte";

export const FileIcon = ({
    text,
    className,
}: {
    text: ComparedText;
    className?: string;
}) => {
    if (!text.changed)
        return (
            <FileTextIcon className={`text-muted-foreground ${className}`} />
        );
    if (!text.before)
        return <FilePlusIcon className={`text-added ${className}`} />;
    if (!text.after)
        return <FileMinusIcon className={`text-removed ${className}`} />;
    return <FileDiffIcon className={`text-muted-foreground ${className}`} />;
};

export const Stat = ({ text }: { text: ComparedText }) => (
    <span className="flex gap-1.5 font-mono text-xs tabular-nums">
        {text.stat.added > 0 && (
            <span className="text-added">+{text.stat.added}</span>
        )}
        {text.stat.removed > 0 && (
            <span className="text-removed">−{text.stat.removed}</span>
        )}
    </span>
);

const LINE = {
    same: { row: "", sign: " ", word: "" },
    added: {
        row: "bg-added-line",
        sign: "+",
        word: "rounded-xs bg-added-word",
    },
    removed: {
        row: "bg-removed-line",
        sign: "−",
        word: "rounded-xs bg-removed-word",
    },
};

const Words = ({ line }: { line: DiffLine }) =>
    line.pieces.map((piece, i) =>
        // A whole new line needs no more than its color.
        piece.kind === "same" || line.pieces.length === 1 ? (
            <span key={i}>{typeset(piece.text)}</span>
        ) : (
            <mark
                key={i}
                className={`text-inherit box-decoration-clone ${LINE[line.kind].word}`}
            >
                {typeset(piece.text)}
            </mark>
        ),
    );

const Gutter = ({ children, tone }: { children: ReactNode; tone: string }) => (
    <span
        className={`w-9 shrink-0 pt-px pr-2 text-right text-xs text-muted-foreground/70 select-none sm:w-10 ${tone}`}
    >
        {children}
    </span>
);

const Line = ({
    line,
    gutters,
}: {
    line: DiffLine | null;
    gutters: "both" | "old" | "new";
}) => {
    if (!line) return <div className="flex-1 bg-muted/60" />;
    const { row, sign } = LINE[line.kind];
    return (
        <div className={`flex min-w-0 flex-1 py-1 ${row}`}>
            {gutters !== "new" && (
                <Gutter tone={gutters === "both" ? "max-sm:hidden" : ""}>
                    {line.oldNumber}
                </Gutter>
            )}
            {gutters !== "old" && (
                <Gutter tone="">
                    {line.newNumber ??
                        (gutters === "both" ? (
                            <span className="sm:hidden">{line.oldNumber}</span>
                        ) : null)}
                </Gutter>
            )}
            <span
                className="w-4 shrink-0 text-muted-foreground select-none"
                aria-hidden
            >
                {sign}
            </span>
            <span className="min-w-0 flex-1 pr-4 break-words">
                {line.kind !== "same" && (
                    <span className="sr-only">
                        {line.kind === "added" ? "Ajouté : " : "Supprimé : "}
                    </span>
                )}
                <Words line={line} />
            </span>
        </div>
    );
};

const Fold = ({ lines, split }: { lines: DiffLine[]; split: boolean }) => {
    const [open, setOpen] = useState(false);
    if (open)
        return lines.map((line, i) =>
            split ? (
                <div className="flex divide-x" key={i}>
                    <Line line={line} gutters="old" />
                    <Line line={line} gutters="new" />
                </div>
            ) : (
                <Line key={i} line={line} gutters="both" />
            ),
        );
    return (
        <button
            type="button"
            onClick={() => setOpen(true)}
            className="flex w-full items-center gap-2 border-y bg-secondary/50 px-3 py-1 text-left font-sans text-xs text-muted-foreground first:border-t-0 last:border-b-0 hover:bg-secondary hover:text-secondary-foreground"
        >
            <UnfoldVerticalIcon className="size-3.5" />
            {lines.length} alinéas inchangés
        </button>
    );
};

const Diff = ({ text, split }: { text: ComparedText; split: boolean }) => {
    const blocks = useMemo(() => foldLines(toLines(text.rows)), [text.rows]);
    return (
        <div className="font-mono text-[0.8125rem]/[1.6]">
            {blocks.map((block, i) => {
                if (block.kind === "fold")
                    return <Fold key={i} lines={block.lines} split={split} />;
                if (!split)
                    return block.lines.map((line, j) => (
                        <Line key={`${i}-${j}`} line={line} gutters="both" />
                    ));
                const [first, second] = block.lines;
                if (!first) return null;
                return (
                    <div className="flex divide-x" key={i}>
                        <Line
                            line={first.kind === "added" ? null : first}
                            gutters="old"
                        />
                        <Line
                            line={
                                first.kind === "removed"
                                    ? (second ?? null)
                                    : first
                            }
                            gutters="new"
                        />
                    </div>
                );
            })}
        </div>
    );
};

const Reading = ({ text }: { text: ComparedText }) => {
    const rows = text.rows.filter((row) => row.after !== null);
    return (
        <ol className="mx-auto max-w-3xl px-4 py-6 sm:px-10">
            {rows.map((row, i) => (
                <li
                    key={i}
                    className={`relative py-1.5 pl-9 text-base/7 break-words ${isChanged(row) ? "border-l-2 border-added" : "border-l-2 border-transparent"}`}
                >
                    <span className="absolute left-2 pt-px font-mono text-xs/7 text-muted-foreground select-none">
                        {i + 1}
                    </span>
                    {typeset(row.after ?? "")}
                </li>
            ))}
        </ol>
    );
};

export const Problems = ({
    items,
}: {
    items: { from: string; reason: string; instruction: string }[];
}) =>
    items.length > 0 && (
        <details className="group border-warning/30 bg-warning-soft text-sm">
            <summary className="flex list-none items-center gap-2 px-4 py-2 text-warning">
                <TriangleAlertIcon className="size-4 shrink-0" />
                {items.length} modification{items.length > 1 ? "s" : ""} à
                vérifier
                <ChevronDownIcon className="ml-auto size-4 transition-transform group-open:rotate-180" />
            </summary>
            <ul className="space-y-3 px-4 pt-1 pb-3">
                {items.map((item, i) => (
                    <li key={i}>
                        <span className="font-medium">{item.from}</span> :{" "}
                        {typeset(item.reason)}
                        <p className="mt-1 border-l-2 pl-3 font-mono text-xs/5 text-muted-foreground">
                            {typeset(item.instruction)}
                        </p>
                    </li>
                ))}
            </ul>
        </details>
    );

export const ArticleDiff = ({
    text,
    view,
    contributors = [],
    folded = false,
}: {
    text: ComparedText;
    view: View;
    contributors?: Person[];
    /** Starts closed. */
    folded?: boolean;
}) => {
    const [open, setOpen] = useState(!folded);
    const notes = text.traces.flatMap(({ from, instruction, outcome }) =>
        outcome.status === "applied"
            ? []
            : [{ from, instruction, reason: outcome.reason }],
    );
    return (
        <details
            open={open}
            onToggle={(event) => setOpen(event.currentTarget.open)}
            className="group/file scroll-mt-16 overflow-clip rounded-md border bg-card"
            id={text.key}
        >
            <summary className="flex list-none items-center gap-2.5 border-b border-transparent bg-muted px-3 py-2 group-open/file:border-border">
                <ChevronDownIcon className="size-4 shrink-0 -rotate-90 text-muted-foreground transition-transform group-open/file:rotate-0" />
                <FileIcon text={text} className="size-4 shrink-0" />
                <span className="min-w-0">
                    <span className="block text-sm font-semibold">
                        {text.title}
                    </span>
                    {text.path.length > 0 && (
                        <span
                            className="block truncate text-xs text-muted-foreground"
                            title={text.path.join(" › ")}
                        >
                            {text.path.join(" › ")}
                        </span>
                    )}
                </span>
                <span className="ml-auto flex shrink-0 items-center gap-3">
                    {contributors.length > 0 && (
                        <span
                            className="flex -space-x-1.5 max-sm:hidden"
                            title={`Amendé par ${contributors.map((p) => p.name).join(", ")}`}
                        >
                            {contributors.slice(0, 5).map((p) => (
                                <PersonAvatar key={p.id} person={p} />
                            ))}
                            {contributors.length > 5 && (
                                <Avatar
                                    size="sm"
                                    className="items-center justify-center bg-accent text-[0.625rem]"
                                >
                                    +{contributors.length - 5}
                                </Avatar>
                            )}
                        </span>
                    )}
                    <Stat text={text} />
                    {text.url && (
                        <a
                            href={text.url}
                            target="_blank"
                            rel="noreferrer"
                            title="Voir sur Légifrance"
                            className="text-muted-foreground hover:text-primary"
                        >
                            <ExternalLinkIcon className="size-4" />
                            <span className="sr-only">Voir sur Légifrance</span>
                        </a>
                    )}
                </span>
            </summary>
            {open && <Problems items={notes} />}
            {!open ? null : view !== "texte" ? (
                <Diff text={text} split={view === "cote"} />
            ) : text.after ? (
                <Reading text={text} />
            ) : (
                <p className="px-4 py-6 text-center text-sm text-muted-foreground">
                    Article supprimé
                </p>
            )}
        </details>
    );
};
