export interface Piece {
    kind: "same" | "added" | "removed";
    text: string;
}

/** A paragraph before and after. Null on the side where it doesn't exist. */
export interface Row {
    before: string | null;
    after: string | null;
    pieces: Piece[];
}

const tokens = (text: string): string[] =>
    text.match(/[\p{L}\d]+|\s+|[^\p{L}\d\s]/gu) ?? [];

/** The longest common subsequence, as pairs of indexes. */
const align = <T>(
    a: T[],
    b: T[],
    score: (x: T, y: T) => number,
): [number, number][] => {
    const width = b.length + 1;
    const best = new Float64Array((a.length + 1) * width);
    for (let i = a.length - 1; i >= 0; i--)
        for (let j = b.length - 1; j >= 0; j--) {
            const gain = score(a[i]!, b[j]!);
            best[i * width + j] = Math.max(
                best[(i + 1) * width + j]!,
                best[i * width + j + 1]!,
                gain > 0 ? gain + best[(i + 1) * width + j + 1]! : 0,
            );
        }
    const pairs: [number, number][] = [];
    for (let i = 0, j = 0; i < a.length && j < b.length; ) {
        const gain = score(a[i]!, b[j]!);
        const here = best[i * width + j];
        if (gain > 0 && here === gain + best[(i + 1) * width + j + 1]!)
            pairs.push([i++, j++]);
        else if (here === best[(i + 1) * width + j]) i++;
        else j++;
    }
    return pairs;
};

const isWord = (token: string) => /[\p{L}\d]/u.test(token);

/** How much two paragraphs have in common, from 0 to 1. */
const similarity = (a: string, b: string): number => {
    if (a === b) return 1;
    const x = tokens(a).filter(isWord);
    const y = tokens(b).filter(isWord);
    const counts = new Map<string, number>();
    for (const word of x) counts.set(word, (counts.get(word) ?? 0) + 1);
    let same = 0;
    for (const word of y) {
        const left = counts.get(word) ?? 0;
        if (left) same++;
        counts.set(word, left - 1);
    }
    return (2 * same) / (x.length + y.length || 1);
};

export const diffWords = (before: string, after: string): Piece[] => {
    if (before === after) return [{ kind: "same", text: before }];
    const a = tokens(before);
    const b = tokens(after);
    // A common word anchors more than a common space, or the diff turns to confetti.
    const pairs = align(a, b, (x, y) => (x !== y ? 0 : isWord(x) ? 1 : 0.1));
    const pieces: Piece[] = [];
    const push = (kind: Piece["kind"], text: string) => {
        if (!text) return;
        const last = pieces.at(-1);
        if (last?.kind === kind) last.text += text;
        else pieces.push({ kind, text });
    };
    let i = 0;
    let j = 0;
    for (const [x, y] of [...pairs, [a.length, b.length] as const]) {
        push("removed", a.slice(i, x).join(""));
        push("added", b.slice(j, y).join(""));
        if (x < a.length) push("same", a[x]!);
        i = x + 1;
        j = y + 1;
    }
    return bridge(pieces);
};

const words = (text: string): number =>
    (text.match(/[\p{L}\d]+/gu) ?? []).length;

/** A word or two left between two changes read better as a part of them. */
const bridge = (pieces: Piece[]): Piece[] => {
    const result: Piece[] = [];
    let removed = "";
    let added = "";
    const flush = () => {
        if (removed) result.push({ kind: "removed", text: removed });
        if (added) result.push({ kind: "added", text: added });
        removed = added = "";
    };
    pieces.forEach((piece, i) => {
        if (piece.kind === "removed") removed += piece.text;
        else if (piece.kind === "added") added += piece.text;
        else {
            const kept = words(piece.text);
            const near = [pieces[i + 1], pieces[i + 2]]
                .filter((next) => next && next.kind !== "same")
                .reduce((sum, next) => sum + words(next!.text), 0);
            const around = words(`${removed} ${added}`) + near;
            if (near && removed && added && kept <= 2 && around > 3 * kept) {
                removed += piece.text;
                added += piece.text;
            } else {
                flush();
                result.push(piece);
            }
        }
    });
    flush();
    return result;
};

export const diffParagraphs = (before: string[], after: string[]): Row[] => {
    const pairs = align(before, after, (a, b) => {
        const score = similarity(a, b);
        return score >= 0.35 ? score : 0;
    });
    const rows: Row[] = [];
    let i = 0;
    let j = 0;
    for (const [x, y] of [...pairs, [before.length, after.length] as const]) {
        for (; i < x; i++)
            rows.push({
                before: before[i]!,
                after: null,
                pieces: [{ kind: "removed", text: before[i]! }],
            });
        for (; j < y; j++)
            rows.push({
                before: null,
                after: after[j]!,
                pieces: [{ kind: "added", text: after[j]! }],
            });
        if (x < before.length)
            rows.push({
                before: before[x]!,
                after: after[y]!,
                pieces: diffWords(before[x]!, after[y]!),
            });
        i = x + 1;
        j = y + 1;
    }
    return rows;
};

export const isChanged = (row: Row): boolean => row.before !== row.after;

/** A line as git shows it: a changed paragraph is the old one, then the new one. */
export interface DiffLine {
    kind: Piece["kind"];
    oldNumber: number | null;
    newNumber: number | null;
    pieces: Piece[];
}

const lineOf = (
    kind: "added" | "removed",
    row: Row,
    number: number,
): DiffLine => ({
    kind,
    oldNumber: kind === "removed" ? number : null,
    newNumber: kind === "added" ? number : null,
    pieces: row.pieces.filter((p) => p.kind === "same" || p.kind === kind),
});

/** Each row's lines: one if it is the same, or only on one side, else two. */
export const toLines = (rows: Row[]): DiffLine[][] => {
    let before = 0;
    let after = 0;
    return rows.map((row) => {
        if (row.before !== null) before++;
        if (row.after !== null) after++;
        if (!isChanged(row))
            return [
                {
                    kind: "same",
                    oldNumber: before,
                    newNumber: after,
                    pieces: row.pieces,
                },
            ];
        return [
            ...(row.before === null ? [] : [lineOf("removed", row, before)]),
            ...(row.after === null ? [] : [lineOf("added", row, after)]),
        ];
    });
};

export interface DiffBlock {
    kind: "row" | "fold";
    lines: DiffLine[];
}

const CONTEXT = 1;

/** Folds what is far from any change. */
export const foldLines = (rows: DiffLine[][]): DiffBlock[] => {
    const near = rows.map((_, i) =>
        rows
            .slice(Math.max(0, i - CONTEXT), i + CONTEXT + 1)
            .some(([line]) => line?.kind !== "same"),
    );
    const blocks: DiffBlock[] = [];
    rows.forEach((lines, i) => {
        const last = blocks.at(-1);
        if (near[i]) blocks.push({ kind: "row", lines });
        else if (last?.kind === "fold") last.lines.push(...lines);
        else blocks.push({ kind: "fold", lines: [...lines] });
    });
    // One hidden line takes as much room as the button that hides it.
    return blocks.map((block) =>
        block.kind === "fold" && block.lines.length === 1
            ? { ...block, kind: "row" }
            : block,
    );
};
